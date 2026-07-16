import posthog from "posthog-js";

// Explicit session_recording (rather than relying on the project-level
// "record all sessions" toggle in PostHog's dashboard) so replay is
// guaranteed on regardless of that project setting - this project also
// receives events from another app, and that toggle is project-wide.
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
    session_recording: {
      recordCrossOriginIframes: false,
    },
    // Catches uncaught exceptions and unhandled promise rejections
    // automatically (window.onerror / unhandledrejection) and links each one
    // to the session's replay - errorBoundary.tsx additionally reports React
    // render-tree crashes explicitly via posthog.captureException, since
    // those unmount the tree before this autocapture path would otherwise
    // have anything useful to show the user.
    capture_exceptions: true,
  });
}

// Used by the bug report form (tv-tracker-prd-addendum-bug-reporting.md
// §3.3) to link a GitHub issue back to the session that hit the bug. Not
// available until initPosthog() has run and a session has actually started
// recording, hence the null fallback rather than throwing.
export function getReplayUrl(): string | null {
  if (!import.meta.env.VITE_POSTHOG_KEY || !import.meta.env.VITE_POSTHOG_PROJECT_ID) return null;
  const sessionId = posthog.get_session_id();
  if (!sessionId) return null;
  return `https://us.posthog.com/project/${import.meta.env.VITE_POSTHOG_PROJECT_ID}/replay/${sessionId}`;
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
