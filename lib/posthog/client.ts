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
