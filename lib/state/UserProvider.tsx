"use client";

import { createContext, useContext, useState } from "react";
import type { UserProfile } from "@/lib/data/types";

type UserContextValue = {
  email: string;
  setEmail: (email: string) => void;
};

const UserContext = createContext<UserContextValue | null>(null);

// Shared so the avatar's initial (TabsChrome) and the Settings page's editable
// email row stay in sync, the same way WatchListStoreProvider keeps the Watch
// List and Episode Sheet in sync. Phase 1: in-memory only, seeded once from
// the mock user record fetched in the root layout. Phase 4 persists writes
// through to the real Supabase user record too, without changing this API.
export function UserProvider({ initial, children }: { initial: UserProfile; children: React.ReactNode }) {
  const [email, setEmail] = useState(initial.email);
  return <UserContext.Provider value={{ email, setEmail }}>{children}</UserContext.Provider>;
}

export function useUser() {
  const ctx = useContext(UserContext);
  if (!ctx) throw new Error("useUser must be used within a UserProvider");
  return ctx;
}
