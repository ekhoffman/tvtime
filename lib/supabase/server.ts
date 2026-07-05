import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

// One per request: Server Components, Server Actions, and Route Handlers each
// need their own client since cookie writes are only possible from the
// latter two (see lib/supabase/server.ts callers).
export async function createClient() {
  const cookieStore = await cookies();

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            for (const { name, value, options } of cookiesToSet) {
              cookieStore.set(name, value, options);
            }
          } catch {
            // Called from a Server Component during render, where cookies
            // can't be set. Safe to ignore as long as proxy.ts is refreshing
            // the session on every request (it is — see proxy.ts).
          }
        },
      },
    },
  );
}
