import { createClient as createSupabaseClient } from "@supabase/supabase-js";

// Plain supabase-js client (not @supabase/ssr's createBrowserClient) - the
// SSR-oriented cookie-based session storage that package provides was only
// ever needed so a Next.js server component could read the session; this
// app has had no server since the Vite migration. Cookies also turned out
// to be actively worse for the "don't make me log in constantly" goal:
// Safari/WebKit caps JS-writable cookies (document.cookie, which is how
// @supabase/ssr's browser client persists sessions) at 7 days of retention
// regardless of any Max-Age set, as part of Intelligent Tracking Prevention
// - a session could never outlive that no matter what Supabase's own token
// settings said. Plain supabase-js persists to localStorage by default
// instead, which isn't subject to that same cap, and is the natural choice
// for a pure client-side SPA with no cookie/server dependency left anyway.
export function createClient() {
  return createSupabaseClient(
    import.meta.env.VITE_SUPABASE_URL,
    import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
  );
}
