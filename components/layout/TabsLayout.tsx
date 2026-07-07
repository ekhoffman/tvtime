import { useEffect, useState } from "react";
import { Outlet } from "react-router-dom";
import { TabsChrome } from "@/components/layout/TabsChrome";

// TEMPORARY diagnostic overlay for the mobile Safari/Chrome header-cutoff
// bug - only renders when the page is loaded with ?debug=1 (see main.tsx
// for how that reaches localStorage). Several theory-driven fixes attempted
// here have each made real-device behavior worse or hasn't changed it, so
// this replaces guessing with an actual timeline of window.scrollY,
// visualViewport height, and the internal scroll container's scrollTop as
// they change - remove once the bug is actually understood and fixed.
function TabsDebugOverlay({ lines }: { lines: string[] }) {
  return (
    <div
      className="fixed inset-x-2 top-2 z-50 max-h-[45vh] overflow-y-auto rounded-lg p-2 font-mono text-[10px] leading-tight text-white"
      style={{ background: "rgba(0,0,0,0.85)", pointerEvents: "none" }}
    >
      {lines.map((line, i) => (
        <div key={i}>{line}</div>
      ))}
    </div>
  );
}

export function TabsLayout() {
  const debugEnabled = typeof window !== "undefined" && localStorage.getItem("tvtime-debug") === "1";
  const [debugLines, setDebugLines] = useState<string[]>([]);

  useEffect(() => {
    if (!debugEnabled) return;
    const log: string[] = [];
    const start = performance.now();

    function push(label: string, extra: Record<string, string | number>) {
      const t = Math.round(performance.now() - start);
      const parts = Object.entries(extra).map(([k, v]) => `${k}=${v}`);
      log.push(`[${t}ms ${label}] ${parts.join(" ")}`);
      // Keep only the most recent lines so the overlay doesn't grow
      // unbounded over a long manual test session.
      setDebugLines(log.slice(-20));
    }

    const container = document.getElementById("tab-scroll-container");

    push("mount", {
      scrollY: Math.round(window.scrollY),
      docScrollHeight: document.documentElement.scrollHeight,
      innerH: window.innerHeight,
      vvH: Math.round(window.visualViewport?.height ?? -1),
      containerScrollTop: Math.round(container?.scrollTop ?? -1),
    });

    const onWindowScroll = () => push("win-scroll", { scrollY: Math.round(window.scrollY) });
    const onVvResize = () =>
      push("vv-resize", {
        vvH: Math.round(window.visualViewport?.height ?? -1),
        innerH: window.innerHeight,
        scrollY: Math.round(window.scrollY),
      });
    const onContainerScroll = () => push("container-scroll", { scrollTop: Math.round(container?.scrollTop ?? -1) });
    // Touch events aren't scroll per se, but capture whether/when a touch on
    // the page actually happens, to line up against the scroll/resize
    // timeline above.
    const onTouchStart = () => push("touchstart", {});
    const onTouchEnd = () => push("touchend", { scrollY: Math.round(window.scrollY) });

    window.addEventListener("scroll", onWindowScroll, { passive: true });
    window.visualViewport?.addEventListener("resize", onVvResize);
    container?.addEventListener("scroll", onContainerScroll, { passive: true });
    window.addEventListener("touchstart", onTouchStart, { passive: true });
    window.addEventListener("touchend", onTouchEnd, { passive: true });

    return () => {
      window.removeEventListener("scroll", onWindowScroll);
      window.visualViewport?.removeEventListener("resize", onVvResize);
      container?.removeEventListener("scroll", onContainerScroll);
      window.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("touchend", onTouchEnd);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="flex h-full flex-col">
      <TabsChrome />
      {/* Owns its own scroll instead of the document/window - keeps Watch
          List/Search scrolling fully independent of iOS Chrome's
          address-bar chrome, which only animates in response to top-level
          document scroll. WatchListView's mount-time scroll-to-Watch-Next
          used to fight that chrome animation directly via window.scrollTo -
          a real device confirmed that landed the right scrollY immediately
          but still rendered visually cropped until the chrome caught up on
          the user's next touch. Scrolling inside this nested container
          instead never triggers or depends on that chrome animation at all,
          and TabsChrome no longer needs to be sticky/overlay anything since
          it now sits outside the scrollable area entirely. */}
      <div id="tab-scroll-container" className="min-h-0 flex-1 overflow-y-auto">
        <Outlet />
      </div>
      {debugEnabled && <TabsDebugOverlay lines={debugLines} />}
    </div>
  );
}
