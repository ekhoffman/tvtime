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
    getUser().then(setUser);
    getWatchListSections().then(setSections);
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
