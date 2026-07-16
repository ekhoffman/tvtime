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
  },
});
