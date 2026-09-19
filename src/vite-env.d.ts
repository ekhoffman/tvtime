/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/react" />

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL: string;
  readonly VITE_SUPABASE_PUBLISHABLE_KEY: string;
  readonly VITE_POSTHOG_KEY: string;
  readonly VITE_POSTHOG_HOST: string;
  readonly VITE_POSTHOG_PROJECT_ID: string;
  readonly VITE_APP_ENV: string;
  /** TMDB v3 API key or v4 read-access token - only used to resolve per-episode IMDb ids. Optional: the IMDb chip is simply hidden without it. */
  readonly VITE_TMDB_API_KEY?: string;
  // Injected at build time via vite.config.ts's `define`, not a real env var
  // read at runtime - see that file for why (Vite only exposes real
  // VITE_-prefixed vars, but Cloudflare Pages' CF_PAGES_COMMIT_SHA is a
  // build-time-only var, not one that reaches the browser on its own).
  readonly VITE_COMMIT_SHA: string;
}

// Injected at build time via vite.config.ts's `define` (package.json's version).
declare const __APP_VERSION__: string;

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
