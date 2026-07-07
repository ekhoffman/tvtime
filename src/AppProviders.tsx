import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { UserProvider } from "@/lib/state/UserProvider";
import { WatchListStoreProvider } from "@/lib/state/WatchListStore";
import { getUser } from "@/lib/data/user";
import { getWatchListSections } from "@/lib/data/watch-list";
import type { UserProfile } from "@/lib/data/types";
import type { WatchListSections } from "@/lib/data/types";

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
  const [user, setUser] = useState<UserProfile | null>(null);
  const [sections, setSections] = useState<WatchListSections | null>(null);

  useEffect(() => {
    // StrictMode double-invokes effects with no cleanup (deliberately, to
    // surface exactly this class of bug) - without this guard, the entire
    // getWatchListSections() pipeline (including its own internal paginated
    // sub-fetches for large accounts) fired twice concurrently on every
    // mount, which is what caused the duplicate-key warnings: two
    // independent full runs raced each other's offset-based pagination
    // requests against the same live tables.
    let ignore = false;
    // Sequenced (not Promise.all) on purpose: getWatchListSections needs the
    // user's id, and getUser() is one cheap auth-server round trip - cheaper
    // than having getWatchListSections independently re-verify the session
    // itself (which it used to do, duplicating this exact call).
    getUser().then((u) => {
      if (ignore) return;
      setUser(u);
      getWatchListSections(u.id).then((s) => {
        if (!ignore) setSections(s);
      });
    });
    return () => {
      ignore = true;
    };
  }, []);

  if (!user || !sections) return null;

  return (
    <UserProvider initial={user}>
      <WatchListStoreProvider initial={sections}>
        {children}
      </WatchListStoreProvider>
    </UserProvider>
  );
}
