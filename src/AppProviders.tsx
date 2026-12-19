import { useCallback, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { UserProvider } from "@/lib/state/UserProvider";
import { WatchListStoreProvider, type HistoryLoad, type LiveTrioLoad, type RefetchKind } from "@/lib/state/WatchListStore";
import { loadCachedWatchList } from "@/lib/state/watch-list-cache";
import { isWatchListStale, WATCH_LIST_POLL_INTERVAL_MS } from "@/lib/state/watch-list-refresh";
import { useAuthSession } from "@/lib/state/AuthSessionContext";
import { fetchTrackedShowsInfo, fetchWatchedPage, getLiveTrioSections } from "@/lib/data/watch-list";
import { createClient } from "@/lib/supabase/client";
import type { UserProfile } from "@/lib/data/types";
import { recordRouteChange } from "@/lib/bugReport/context";
import { BugReportLauncher } from "@/components/bugReport/BugReportLauncher";
import { ErrorBanner } from "@/components/ui/ErrorBanner";

// Wraps the authenticated subtree (RequireAuth has already confirmed a
// session exists by the time this renders) - bootstraps the two providers
// that used to be seeded synchronously from the root Server Component's
// awaited props. WatchListStoreProvider mounts immediately (no loading gate
// here) and is fed by two independent fetches below that each run on mount
// and resolve on their own schedule - whichever finishes first renders
// first, instead of the whole page waiting on both. WatchListStoreProvider's
// own store then owns all further mutation of that data. The live trio's
// fetch also re-runs in the background when it goes stale (see the refresh
// effect below).
//
// A plain children-accepting wrapper, not a route element rendering
// <Outlet/> - it has to enclose AppRoutes' two sibling <Routes> blocks (the
// background page and, when a backgroundLocation is present, the episode
// modal) as one shared instance. Wrapping each Routes block in its own
// separate <AppProviders> (as an earlier version of this file did) mounted
// two independent WatchListStoreProviders with two independent fetches -
// opening the episode sheet as a modal silently doubled every request this
// component makes, and worse, meant the modal and the page behind it read
// from two disconnected stores.
export function AppProviders({ children }: { children: ReactNode }) {
  // Built directly from the Session RequireAuth already fetched, rather than
  // an independent supabase.auth.getUser() call - unlike getSession(),
  // getUser() makes a real round trip to Supabase's auth server, and that
  // was a second, fully-blocking auth request stacked in front of the
  // watch-list fetch below on every app load. See AuthSessionContext.
  const session = useAuthSession();
  const user: UserProfile = {
    id: session.user.id,
    email: session.user.email ?? "",
    pendingEmail: session.user.new_email || undefined,
  };
  // The last Watch List this device saw (see watch-list-cache.ts), shown
  // immediately so reopening the app doesn't sit on a skeleton while the
  // fetches below run - they still always run, and replace it on arrival.
  // Read once, at mount: localStorage is synchronous, and reading it in a
  // state initializer (rather than an effect) is what lets the very first
  // render already have real cards.
  const [cached] = useState(() => loadCachedWatchList(user.id));
  const [historyData, setHistoryData] = useState<HistoryLoad | null>(() =>
    cached
      ? {
          page: { cards: cached.sections.watched, hasMore: cached.sections.hasMoreWatched },
          fetchStartedAt: cached.savedAt,
          fromCache: true,
        }
      : null
  );
  const [liveTrioData, setLiveTrioData] = useState<LiveTrioLoad | null>(() =>
    cached
      ? {
          sections: {
            watchNext: cached.sections.watchNext,
            watchLater: cached.sections.watchLater,
            notStarted: cached.sections.notStarted,
          },
          rewatchStartedAtByShow: cached.rewatchStartedAtByShow,
          fetchStartedAt: cached.savedAt,
          fromCache: true,
        }
      : null
  );
  const [historyError, setHistoryError] = useState(false);
  const [liveTrioError, setLiveTrioError] = useState(false);
  // Bumping either token re-runs only that fetch's effect below (see the
  // dependency arrays) - a retry doesn't need to re-fetch the dataset that
  // already succeeded.
  const [historyRetryToken, setHistoryRetryToken] = useState(0);
  const [liveTrioRetryToken, setLiveTrioRetryToken] = useState(0);
  // Bumped to re-fetch the live trio in the background - see the refresh
  // effect below. Kept apart from the retry token only for readability; both
  // just re-run the same fetch effect.
  const [liveTrioRefreshToken, setLiveTrioRefreshToken] = useState(0);
  // When the live trio currently on screen was fetched (null until the first
  // load succeeds) - a ref since only the refresh check reads it.
  const liveTrioLoadedAt = useRef<number | null>(null);

  // Feeds the bug report form's "recent navigation" debug context - this is
  // the one place both sibling <Routes> blocks in AppRoutes (background page
  // + episode modal) are guaranteed to render underneath, so it sees every
  // route change regardless of which block caused it.
  const location = useLocation();
  useEffect(() => {
    recordRouteChange(location.pathname);
  }, [location.pathname]);

  // Two separate effects (not one shared one) since these are two
  // independent fetch chains - each renders and can fail/retry on its own
  // schedule, regardless of the other. StrictMode double-invokes effects
  // with no cleanup (deliberately, to surface exactly this class of bug) -
  // without the `ignore` guard in each, a large account's own internal
  // paginated sub-fetches fired twice concurrently on every mount, which is
  // what caused the duplicate-key warnings seen previously.
  useEffect(() => {
    let ignore = false;
    const supabase = createClient();
    const fetchStartedAt = Date.now();

    fetchWatchedPage(supabase, user.id, 0)
      .then((page) => {
        if (ignore) return;
        setHistoryData({ page, fetchStartedAt });
        setHistoryError(false);
      })
      .catch(() => {
        if (!ignore) setHistoryError(true);
      });

    return () => {
      ignore = true;
    };
  }, [user.id, historyRetryToken]);

  // See WatchListStoreProvider's scheduleRefetch. The retry tokens are just
  // "run this fetch again" counters, so they double as the refetch trigger.
  const requestRefetch = useCallback((kind: RefetchKind) => {
    if (kind === "history") setHistoryRetryToken((t) => t + 1);
    else setLiveTrioRetryToken((t) => t + 1);
  }, []);

  useEffect(() => {
    let ignore = false;
    const supabase = createClient();
    const fetchStartedAt = Date.now();

    fetchTrackedShowsInfo(supabase, user.id)
      .then((tracked) => getLiveTrioSections(supabase, user.id, tracked).then((trio) => ({ tracked, trio })))
      .then(({ tracked, trio }) => {
        if (ignore) return;
        liveTrioLoadedAt.current = fetchStartedAt;
        setLiveTrioData({ sections: trio, rewatchStartedAtByShow: tracked.rewatchStartedAtByShow, fetchStartedAt });
        setLiveTrioError(false);
      })
      .catch(() => {
        // A failed background refresh keeps the list already on screen
        // instead of flagging an error over it - the next one retries.
        if (!ignore && liveTrioLoadedAt.current === null) setLiveTrioError(true);
      });

    return () => {
      ignore = true;
    };
  }, [user.id, liveTrioRetryToken, liveTrioRefreshToken]);

  // Re-fetches the live trio when the app comes back to the foreground with
  // stale data, and periodically while it stays open - see
  // watch-list-refresh.ts for why. Skipped until the first load succeeds
  // (the error banner's retry covers that case).
  useEffect(() => {
    function refreshIfStale() {
      if (document.visibilityState !== "visible") return;
      const loadedAt = liveTrioLoadedAt.current;
      if (loadedAt === null || !isWatchListStale(loadedAt, Date.now())) return;
      setLiveTrioRefreshToken((t) => t + 1);
    }

    document.addEventListener("visibilitychange", refreshIfStale);
    const interval = setInterval(refreshIfStale, WATCH_LIST_POLL_INTERVAL_MS);
    return () => {
      document.removeEventListener("visibilitychange", refreshIfStale);
      clearInterval(interval);
    };
  }, []);

  return (
    <UserProvider initial={user}>
      <WatchListStoreProvider historyData={historyData} liveTrioData={liveTrioData} requestRefetch={requestRefetch}>
        {(historyError || liveTrioError) && (
          <div className="px-5 pt-3.5">
            <ErrorBanner
              message="Couldn't load your watch list. Check your connection and try again."
              onRetry={() => {
                if (historyError) setHistoryRetryToken((t) => t + 1);
                if (liveTrioError) setLiveTrioRetryToken((t) => t + 1);
              }}
            />
          </div>
        )}
        {children}
        <BugReportLauncher />
      </WatchListStoreProvider>
    </UserProvider>
  );
}
