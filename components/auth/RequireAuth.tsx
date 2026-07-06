import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { createClient } from "@/lib/supabase/client";

type AuthStatus = "loading" | "authed" | "anon";

// Replaces middleware.ts's redirect gating. Session refresh (the other half
// of what middleware.ts did) needs no client-side equivalent - the browser
// Supabase client already auto-refreshes the access token before expiry.
export function RequireAuth({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>("loading");
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    const supabase = createClient();
    supabase.auth.getSession().then(({ data: { session } }) => {
      setStatus(session ? "authed" : "anon");
    });
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setStatus(session ? "authed" : "anon");
    });
    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (status === "anon" && location.pathname !== "/login") navigate("/login", { replace: true });
    if (status === "authed" && location.pathname === "/login") navigate("/", { replace: true });
  }, [status, location.pathname, navigate]);

  // Brief unavoidable window while getSession() resolves - there's no server
  // to pre-resolve this before first paint the way middleware.ts could.
  if (status === "loading") return null;
  // The redirect effect above is about to fire; render nothing in the meantime
  // rather than flashing protected content.
  if (status === "anon" && location.pathname !== "/login") return null;

  return <>{children}</>;
}
