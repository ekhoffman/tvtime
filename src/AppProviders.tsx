import { useEffect, useState } from "react";
import { Outlet } from "react-router-dom";
import { UserProvider } from "@/lib/state/UserProvider";
import { WatchListStoreProvider } from "@/lib/state/WatchListStore";
import { getUser } from "@/lib/data/user";
import { getWatchListSections } from "@/lib/data/watch-list";
import type { UserProfile } from "@/lib/data/types";
import type { WatchListSections } from "@/lib/data/types";

// Layout-route element mounted only for the authenticated subtree (RequireAuth
// has already confirmed a session exists by the time this renders) - bootstraps
// the two providers that used to be seeded synchronously from the root
// Server Component's awaited props. Both fetches run once on mount and stay
// live for the rest of the session; WatchListStoreProvider's own store then
// owns all further mutation of that data.
export function AppProviders() {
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
    getUser().then((u) => {
      if (!ignore) setUser(u);
    });
    getWatchListSections().then((s) => {
      if (!ignore) setSections(s);
    });
    return () => {
      ignore = true;
    };
  }, []);

  if (!user || !sections) return null;

  return (
    <UserProvider initial={user}>
      <WatchListStoreProvider initial={sections}>
        <Outlet />
      </WatchListStoreProvider>
    </UserProvider>
  );
}
