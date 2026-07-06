import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

// Next.js 16 renamed Middleware to Proxy, but Proxy always runs on the
// Node.js runtime with no way to opt back into Edge (`export const runtime`
// throws if set in a proxy.ts file) - and @opennextjs/cloudflare doesn't yet
// support Node-runtime middleware at all (hard build error). Since this file
// does nothing Node-specific (just @supabase/ssr's cookie refresh, which is
// Edge-safe), staying on the deprecated middleware.ts convention - which
// still defaults to Edge - is the documented, maintainer-recommended
// workaround until proxy.ts support lands in the adapter:
// https://github.com/opennextjs/opennextjs-cloudflare/issues/1277
// Runs on every request to refresh the Supabase session cookie and gate
// unauthenticated access, per PRD §6.
export async function middleware(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          for (const { name, value } of cookiesToSet) {
            request.cookies.set(name, value);
          }
          response = NextResponse.next({ request });
          for (const { name, value, options } of cookiesToSet) {
            response.cookies.set(name, value, options);
          }
        },
      },
    },
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const isLoginPage = request.nextUrl.pathname.startsWith("/login");

  if (!user && !isLoginPage) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    return NextResponse.redirect(url);
  }

  if (user && isLoginPage) {
    const url = request.nextUrl.clone();
    url.pathname = "/";
    return NextResponse.redirect(url);
  }

  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};
