import { defineConfig, devices } from "@playwright/test";

const PORT = 5173;
const BASE_URL = `http://localhost:${PORT}`;

export default defineConfig({
  testDir: "./e2e",
  // Not fullyParallel: search.spec.ts hits the real, rate-limited TVMaze
  // search API (see SearchView's own comment on why it isn't mocked) -
  // running several workers' worth of browser contexts at once was
  // observed to silently starve/delay that request past a 10s assertion
  // timeout under load, with no error at the network layer to explain it.
  // A small suite like this doesn't need the speedup badly enough to chase
  // that down further right now.
  workers: 1,
  // A shared seeded Supabase account backs every run (see AGENTS.md's "Test
  // account" section) - retries would double-execute a test's own
  // track/untrack or mark/unmark cleanup step, silently corrupting the
  // baseline instead of just failing loudly.
  retries: 0,
  reporter: "html",
  globalSetup: "./e2e/global-setup.ts",
  use: {
    baseURL: BASE_URL,
    // Populated by global-setup.ts (one login, reused by every test file
    // except auth.spec.ts, which explicitly opts out - see that file).
    storageState: "e2e/.auth/user.json",
    trace: "on-first-retry",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  // Starts the real Vite dev server rather than a production build:
  // BugReportLauncher hides itself in dev (import.meta.env.DEV), which is
  // exactly what this suite wants - no risk of a test accidentally filing a
  // real GitHub issue via the floating bug-report button.
  webServer: {
    command: "npm run dev",
    url: BASE_URL,
    reuseExistingServer: !process.env.CI,
    stdout: "pipe",
    // The Episode Sheet's IMDb chip only looks anything up when a TMDB key
    // is configured (lib/tmdb/client.ts) - e2e/episode-imdb-link.spec.ts
    // mocks every request it makes, so a placeholder is enough and no real
    // key is ever needed (or spent) by the suite. Note this only applies to
    // a dev server Playwright starts itself, not a reused one.
    //
    // CF_PAGES_COMMIT_SHA gives the dev build a fixed identity (it's "local"
    // otherwise, and a local build deliberately never shows the "update
    // available" UI - see lib/pwa/latest-build.ts) so
    // e2e/update-available.spec.ts can mock /version.json as newer or same.
    env: {
      VITE_TMDB_API_KEY: process.env.VITE_TMDB_API_KEY || "e2e-placeholder-key",
      CF_PAGES_COMMIT_SHA: "e2e-current-build",
    },
  },
});
