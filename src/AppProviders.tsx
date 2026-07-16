import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { UserProvider } from "@/lib/state/UserProvider";
import { WatchListStoreProvider } from "@/lib/state/WatchListStore";
import { useAuthSession } from "@/lib/state/AuthSessionContext";
import { fetchTrackedShowsInfo, fetchWatchedPage, getLiveTrioSections } from "@/lib/data/watch-list";
import { createClient } from "@/lib/supabase/client";
import type { UserProfile, WatchedPage, WatchListSections } from "@/lib/data/types";
import { recordRouteChange } from "@/lib/bugReport/context";
import { BugReportLauncher } from "@/components/bugReport/BugReportLauncher";

// Wraps the authenticated subtree (RequireAuth has already confirmed a
// session exists by the time this renders) - bootstraps the two providers
// that used to be seeded synchronously from the root Server Component's
// awaited props. WatchListStoreProvider mounts immediately (no loading gate
// here) and is fed by two independent fetches below that each run once on
// mount and resolve on their own schedule - whichever finishes first renders
// first, instead of the whole page waiting on both. WatchListStoreProvider's
// own store then owns all further mutation of that data.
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
  const [historyData, setHistoryData] = useState<WatchedPage | null>(null);
  const [liveTrioData, setLiveTrioData] = useState<Pick<WatchListSections, "watchNext" | "watchLater" | "notStarted"> | null>(
    null,
  );

  // Feeds the bug report form's "recent navigation" debug context - this is
  // the one place both sibling <Routes> blocks in AppRoutes (background page
  // + episode modal) are guaranteed to render underneath, so it sees every
  // route change regardless of which block caused it.
  const location = useLocation();
  useEffect(() => {
    recordRouteChange(location.pathname);
  }, [location.pathname]);

  useEffect(() => {
    // StrictMode double-invokes effects with no cleanup (deliberately, to
    // surface exactly this class of bug) - without a guard, either
    // pipeline's own internal paginated sub-fetches (for large accounts)
    // fired twice concurrently on every mount, which is what caused the
    // duplicate-key warnings: two independent full runs racing each other's
    // offset-based pagination requests against the same live tables. Two
    // separate flags (not one shared one) since these are two independent
    // fetch chains - fires whichever settles first regardless of the other.
    let ignoreHistory = false;
    let ignoreLiveTrio = false;
    const supabase = createClient();

    fetchWatchedPage(supabase, user.id, 0).then((page) => {
      if (!ignoreHistory) setHistoryData(page);
    });

    fetchTrackedShowsInfo(supabase, user.id)
      .then((tracked) => getLiveTrioSections(supabase, user.id, tracked))
      .then((trio) => {
        if (!ignoreLiveTrio) setLiveTrioData(trio);
      });

    return () => {
      ignoreHistory = true;
      ignoreLiveTrio = true;
    };
  }, [user.id]);

  return (
    <UserProvider initial={user}>
      <WatchListStoreProvider historyData={historyData} liveTrioData={liveTrioData}>
        {children}
        <BugReportLauncher />
      </WatchListStoreProvider>
    </UserProvider>
  );
}
