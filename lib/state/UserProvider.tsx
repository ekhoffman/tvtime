"use client";

import { createContext, useContext } from "react";
import type { UserProfile } from "@/lib/data/types";

type UserContextValue = {
  email: string;
  pendingEmail?: string;
};

const UserContext = createContext<UserContextValue | null>(null);

// Shared so the avatar's initial (TabsChrome) and the Settings page's editable
// email row read the same value, the same way WatchListStoreProvider keeps
// the Watch List and Episode Sheet in sync. Seeded once per request from the
// real Supabase auth user fetched in the root layout — email changes go
// through supabase.auth.updateUser() directly (see EditableEmailRow) and
// only take effect (and thus appear here as `email`) after the user confirms
// via the emailed link and the layout re-fetches on next load; `pendingEmail`
// reflects Supabase's own `new_email` field in the meantime.
export function UserProvider({ initial, children }: { initial: UserProfile; children: React.ReactNode }) {
  return (
    <UserContext.Provider value={{ email: initial.email, pendingEmail: initial.pendingEmail }}>
      {children}
    </UserContext.Provider>
  );
}

export function useUser() {
  const ctx = useContext(UserContext);
  if (!ctx) throw new Error("useUser must be used within a UserProvider");
  return ctx;
}
