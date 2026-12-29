import posthog from "posthog-js";

// Session recording is off on purpose, whatever the PostHog project's own
// setting says (that toggle is project-wide, and other apps share the project).
//
// Only initializes in production: .env.local (and any other non-prod
// config) points at the same real PostHog project as prod, so without this
// gate every local dev session - and preview deploy - would get recorded
// alongside real user sessions. VITE_APP_ENV is set per Cloudflare Pages
// build (production vs preview) and to "development" locally.
export function initPosthog() {
  if (import.meta.env.VITE_APP_ENV !== "production") return;
  if (!import.meta.env.VITE_POSTHOG_KEY) return;

  posthog.init(import.meta.env.VITE_POSTHOG_KEY, {
    api_host: import.meta.env.VITE_POSTHOG_HOST,
    person_profiles: "identified_only",
    disable_session_recording: true,
    // Catches uncaught exceptions and unhandled promise rejections
    // automatically (window.onerror / unhandledrejection) - errorBoundary.tsx
    // additionally reports React render-tree crashes explicitly via
    // posthog.captureException, since
    // those unmount the tree before this autocapture path would otherwise
    // have anything useful to show the user.
    capture_exceptions: true,
  });
}

// Explicit reporting for errors PostHog's own autocapture can't see - React
// render-tree crashes unmount the app before window.onerror would otherwise
// have anything useful to show, so ErrorBoundary calls this directly from
// componentDidCatch with the component stack attached. Same production-only
// gate as initPosthog - calling captureException before init (i.e. in dev)
// is a no-op rather than a throw, but skip it explicitly for clarity/symmetry.
export function reportError(error: unknown, extra?: Record<string, unknown>) {
  if (import.meta.env.VITE_APP_ENV !== "production") return;
  if (!import.meta.env.VITE_POSTHOG_KEY) return;
  posthog.captureException(error, extra);
}
