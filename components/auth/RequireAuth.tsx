import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import type { Session } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";
import { AuthSessionContext } from "@/lib/state/AuthSessionContext";
import { LoadingScreen } from "@/components/layout/LoadingScreen";
import { isStandalonePWA } from "@/lib/pwa/isStandalonePWA";
import { clearCachedWatchLists } from "@/lib/state/watch-list-cache";

type AuthStatus = "loading" | "authed" | "anon";

// A deliberate upper bound on how long a session can persist without the
// user actually re-entering credentials, even though the underlying
// refresh token itself doesn't expire on its own (see lib/supabase/client.ts's
// comment on why sessions no longer get cut short by Safari's 7-day cookie
// cap) - a lost/shared device shouldn't stay signed in forever. Enforced
// here (client-side) rather than in the Supabase dashboard's own session
// time-boxing setting, which isn't accessible from this environment/may
// not be available on every plan tier - this works regardless.
//
// The installed (home-screen) PWA gets a much longer cap than a regular
// browser tab: it's a single device-bound app icon rather than one of
// potentially many browser tabs/profiles, so the "lost/shared device"
// risk this guards against is lower, and re-entering credentials every two
// weeks on a phone you use daily is much more annoying than on desktop.
const MAX_SESSION_AGE_MS_BROWSER = 14 * 24 * 60 * 60 * 1000;
const MAX_SESSION_AGE_MS_PWA = 90 * 24 * 60 * 60 * 1000;

// session.user.last_sign_in_at updates only on a real sign-in (entering
// credentials), not on every silent token refresh - exactly "how long ago
// did the user actually log in," which is what the cap above should track.
function isSessionTooOld(session: Session): boolean {
  const lastSignInAt = session.user.last_sign_in_at;
  if (!lastSignInAt) return false;
  const maxAge = isStandalonePWA() ? MAX_SESSION_AGE_MS_PWA : MAX_SESSION_AGE_MS_BROWSER;
  return Date.now() - new Date(lastSignInAt).getTime() > maxAge;
}

// Replaces middleware.ts's redirect gating. Session refresh (the other half
// of what middleware.ts did) needs no client-side equivalent - the browser
// Supabase client already auto-refreshes the access token before expiry.
export function RequireAuth({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>("loading");
  // Kept alongside `status` (rather than derived from it) so AppProviders can
  // read the already-fetched Session via context instead of independently
  // calling supabase.auth.getUser() - see AuthSessionContext.
  const [session, setSession] = useState<Session | null>(null);
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    const supabase = createClient();

    function handleSession(session: Session | null) {
      if (session && isSessionTooOld(session)) {
        // Triggers another onAuthStateChange call below with session=null,
        // which is what actually sets status to "anon" and redirects -
        // mirrors how SettingsPage's own explicit sign-out already works.
        supabase.auth.signOut();
        return;
      }
      // Covers every way out of a session (Settings' sign-out, the age cap
      // above, a sign-out in another tab) - the on-device Watch List copy
      // must never outlive the account it belongs to on a shared device.
      if (!session) clearCachedWatchLists();
      setSession(session);
      setStatus(session ? "authed" : "anon");
    }

    supabase.auth.getSession().then(({ data: { session } }) => handleSession(session));
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => handleSession(session));
    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (status === "anon" && location.pathname !== "/login") navigate("/login", { replace: true });
    if (status === "authed" && location.pathname === "/login") navigate("/", { replace: true });
  }, [status, location.pathname, navigate]);

  // Brief unavoidable window while getSession() resolves - there's no server
  // to pre-resolve this before first paint the way middleware.ts could. Shown
  // as a spinner rather than a blank screen so a slow network read doesn't
  // look like a hang.
  if (status === "loading") return <LoadingScreen />;
  // The redirect effect above is about to fire; render nothing in the meantime
  // rather than flashing protected content.
  if (status === "anon" && location.pathname !== "/login") return null;

  return <AuthSessionContext.Provider value={session}>{children}</AuthSessionContext.Provider>;
}
