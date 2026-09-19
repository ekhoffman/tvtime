import path from "node:path";
import { defineConfig } from "vitest/config";

// Only need the "@/*" -> "./*" alias from tsconfig.json - test targets are
// plain, environment-agnostic modules (lib/format.ts, lib/data/episode-utils.ts,
// lib/state/watch-list-reducers.ts), so no DOM environment or Next.js plugin
// is needed here.
export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "."),
    },
  },
  // Mirrors the build-time constants vite.config.ts injects (see lib/pwa/latest-build.ts).
  define: { __APP_VERSION__: JSON.stringify("0.0.0-test") },
  test: {
    // Vitest's default include glob also matches *.spec.ts, which would
    // otherwise pick up e2e/'s Playwright specs and try to run them as plain
    // Vitest tests (they import `test`/`expect` from @playwright/test, not a
    // real test runner integration, and need a live browser + dev server).
    exclude: ["**/node_modules/**", "**/dist/**", "e2e/**"],
  },
});
