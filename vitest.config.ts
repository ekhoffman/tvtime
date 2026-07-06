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
});
