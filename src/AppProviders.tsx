import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { UserProvider } from "@/lib/state/UserProvider";
import { WatchListStoreProvider } from "@/lib/state/WatchListStore";
import { useAuthSession } from "@/lib/state/AuthSessionContext";
import { getWatchListSections } from "@/lib/data/watch-list";
import type { UserProfile } from "@/lib/data/types";
import type { WatchListSections } from "@/lib/data/types";
import { LoadingScreen } from "@/components/layout/LoadingScreen";
import { recordRouteChange } from "@/lib/bugReport/context";
import { BugReportLauncher } from "@/components/bugReport/BugReportLauncher";

// Wraps the authenticated subtree (RequireAuth has already confirmed a
// session exists by the time this renders) - bootstraps the two providers
// that used to be seeded synchronously from the root Server Component's
// awaited props. Both fetches run once on mount and stay live for the rest
// of the session; WatchListStoreProvider's own store then owns all further
// mutation of that data.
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
  const [sections, setSections] = useState<WatchListSections | null>(null);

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
    // surface exactly this class of bug) - without this guard, the entire
    // getWatchListSections() pipeline (including its own internal paginated
    // sub-fetches for large accounts) fired twice concurrently on every
    // mount, which is what caused the duplicate-key warnings: two
    // independent full runs raced each other's offset-based pagination
    // requests against the same live tables.
    let ignore = false;
    getWatchListSections(user.id).then((s) => {
      if (!ignore) setSections(s);
    });
    return () => {
      ignore = true;
    };
  }, [user.id]);

  if (!sections) return <LoadingScreen />;

  return (
    <UserProvider initial={user}>
      <WatchListStoreProvider initial={sections}>
        {children}
        <BugReportLauncher />
      </WatchListStoreProvider>
    </UserProvider>
  );
}
