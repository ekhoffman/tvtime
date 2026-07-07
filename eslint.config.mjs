import { defineConfig, globalIgnores } from "eslint/config";
import js from "@eslint/js";
import tseslint from "typescript-eslint";
import reactHooks from "eslint-plugin-react-hooks";

const eslintConfig = defineConfig([
  js.configs.recommended,
  ...tseslint.configs.recommended,
  reactHooks.configs.flat["recommended-latest"],
  {
    rules: {
      // Allow underscore-prefixed params to signal "intentionally unused" -
      // used for repository-layer args that a mock implementation ignores but
      // a real backend implementation (Phase 3+) will consume with the same signature.
      "@typescript-eslint/no-unused-vars": ["warn", { argsIgnorePattern: "^_" }],
    },
  },
  globalIgnores([
    "dist/**",
    // Design reference files, not part of the app (see design/README.md):
    "design/**",
    // One-off Node maintenance/import scripts, run directly via `node
    // scripts/x.mjs` - not part of the built app, and not worth teaching
    // this config a Node globals environment just for four files.
    "scripts/**",
  ]),
]);

export default eslintConfig;
