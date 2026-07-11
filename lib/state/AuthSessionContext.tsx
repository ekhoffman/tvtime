import { createContext, useContext } from "react";
import type { Session } from "@supabase/supabase-js";

// Lets AppProviders read the Session that RequireAuth already fetched via
// getSession() to decide auth status, instead of independently calling
// supabase.auth.getUser() to re-derive the same user - unlike getSession(),
// getUser() makes a real round trip to Supabase's auth server (see
// UserProvider.tsx's comment on the same tradeoff elsewhere), and doing that
// again here just to build the initial UserProfile added a redundant,
// fully-blocking network hop to every app load.
export const AuthSessionContext = createContext<Session | null>(null);

export function useAuthSession(): Session {
  const session = useContext(AuthSessionContext);
  if (!session) throw new Error("useAuthSession must be used within RequireAuth's authed subtree");
  return session;
}
