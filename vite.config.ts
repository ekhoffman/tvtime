import path from "path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// Same "@" -> repo root alias vitest.config.ts already uses (and tsconfig.json
// declares) - kept in sync across all three so editor/typecheck/test/build
// resolution all agree.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "."),
    },
  },
});
