// Bug report context capture (tv-tracker-prd-addendum-bug-reporting.md §3.3).
// Plain module-level state, not a React context provider - route history,
// console errors, and failed requests all need to be captured well before
// (and independent of) any component that might eventually read them, and a
// Provider would just be extra indirection around what's really global
// process state for the life of the tab. installBugReportListeners() is
// called once at boot (src/main.tsx, alongside initPosthog()); the rest are
// read by BugReportSheet at submit time via buildBugReportPayload().
import { useEffect } from "react";

const MAX_RING_ENTRIES = 10;
// Hard cap on the assembled payload - if a single error's stack or a page's
// state snapshot balloons this, ring buffers get trimmed (oldest first)
// before the page-context snapshot is ever touched, per the addendum's
// truncation order.
const MAX_PAYLOAD_BYTES = 50_000;

interface RouteEntry {
  pathname: string;
  at: string;
}
interface ConsoleErrorEntry {
  timestamp: string;
  message: string;
  stack?: string;
  source: string;
}
interface FailedRequestEntry {
  timestamp: string;
  method: string;
  url: string;
  status: number;
  duration_ms: number;
}

const routeHistory: RouteEntry[] = [];
const consoleErrors: ConsoleErrorEntry[] = [];
const failedRequests: FailedRequestEntry[] = [];
let currentPageContext: Record<string, unknown> | null = null;

function pushRing<T>(buffer: T[], entry: T) {
  buffer.push(entry);
  if (buffer.length > MAX_RING_ENTRIES) buffer.shift();
}

export function recordRouteChange(pathname: string) {
  pushRing(routeHistory, { pathname, at: new Date().toISOString() });
}

function setPageContext(snapshot: Record<string, unknown> | null) {
  currentPageContext = snapshot;
}

// Registers the calling page's current UI state (season expanded, active
// tab, etc.) as what a bug report should snapshot if submitted while this
// page is mounted. Pass a new object each render only when the state it
// describes actually changes - an object literal recreated every render
// will re-run the effect every render too, which is harmless here (it's
// just an assignment) but worth avoiding via useMemo at the call site.
export function useSetBugContext(snapshot: Record<string, unknown> | null) {
  useEffect(() => {
    setPageContext(snapshot);
    return () => setPageContext(null);
  }, [snapshot]);
}

function urlWithoutQuery(url: string): string {
  try {
    const parsed = new URL(url, window.location.origin);
    return parsed.origin + parsed.pathname;
  } catch {
    return url.split("?")[0];
  }
}

// Wraps console.error / window.onerror / unhandledrejection / fetch once at
// app boot. Deliberately global, irreversible for the tab's lifetime - this
// app has no scenario where bug-report capture needs to be turned back off.
export function installBugReportListeners() {
  const originalConsoleError = console.error;
  console.error = (...args: unknown[]) => {
    pushRing(consoleErrors, {
      timestamp: new Date().toISOString(),
      message: args.map((a) => (a instanceof Error ? a.message : String(a))).join(" ").slice(0, 1000),
      source: "console.error",
    });
    originalConsoleError(...args);
  };

  window.addEventListener("error", (event) => {
    pushRing(consoleErrors, {
      timestamp: new Date().toISOString(),
      message: event.message.slice(0, 1000),
      stack: event.error?.stack?.slice(0, 1000),
      source: "window.onerror",
    });
  });

  window.addEventListener("unhandledrejection", (event) => {
    const reason = event.reason;
    pushRing(consoleErrors, {
      timestamp: new Date().toISOString(),
      message: String(reason instanceof Error ? reason.message : reason).slice(0, 1000),
      stack: reason instanceof Error ? reason.stack?.slice(0, 1000) : undefined,
      source: "unhandledrejection",
    });
  });

  const originalFetch = window.fetch.bind(window);
  window.fetch = async (...args: Parameters<typeof fetch>) => {
    const start = Date.now();
    const [input, init] = args;
    const method = init?.method ?? (input instanceof Request ? input.method : "GET");
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;

    try {
      const response = await originalFetch(...args);
      if (!response.ok) {
        pushRing(failedRequests, {
          timestamp: new Date().toISOString(),
          method,
          url: urlWithoutQuery(url),
          status: response.status,
          duration_ms: Date.now() - start,
        });
      }
      return response;
    } catch (error) {
      pushRing(failedRequests, {
        timestamp: new Date().toISOString(),
        method,
        url: urlWithoutQuery(url),
        status: 0,
        duration_ms: Date.now() - start,
      });
      throw error;
    }
  };
}

export interface BugReportPayload {
  env: string;
  commitSha: string;
  url: string;
  userAgent: string;
  viewport: string;
  timezone: string;
  locale: string;
  replayUrl: string | null;
  pageContext: Record<string, unknown> | null;
  recentNavigation: RouteEntry[];
  recentConsoleErrors: ConsoleErrorEntry[];
  recentFailedRequests: FailedRequestEntry[];
}

export function buildBugReportPayload(extra: { env: string; commitSha: string; replayUrl: string | null }): BugReportPayload {
  const payload: BugReportPayload = {
    env: extra.env,
    commitSha: extra.commitSha,
    url: window.location.href,
    userAgent: navigator.userAgent,
    viewport: `${window.innerWidth}x${window.innerHeight}`,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    locale: navigator.language,
    replayUrl: extra.replayUrl,
    pageContext: currentPageContext,
    recentNavigation: [...routeHistory],
    recentConsoleErrors: [...consoleErrors],
    recentFailedRequests: [...failedRequests],
  };

  // Trim ring buffers oldest-first until under the size cap, before ever
  // touching pageContext - per the addendum's truncation order.
  while (
    JSON.stringify(payload).length > MAX_PAYLOAD_BYTES &&
    (payload.recentConsoleErrors.length || payload.recentFailedRequests.length || payload.recentNavigation.length)
  ) {
    if (payload.recentConsoleErrors.length) payload.recentConsoleErrors.shift();
    else if (payload.recentFailedRequests.length) payload.recentFailedRequests.shift();
    else payload.recentNavigation.shift();
  }

  return payload;
}
