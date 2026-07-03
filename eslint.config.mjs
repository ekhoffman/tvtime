import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      // Allow underscore-prefixed params to signal "intentionally unused" -
      // used for repository-layer args that a mock implementation ignores but
      // a real backend implementation (Phase 3+) will consume with the same signature.
      "@typescript-eslint/no-unused-vars": ["warn", { argsIgnorePattern: "^_" }],
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Cloudflare adapter build output (generated):
    ".open-next/**",
    // Design reference files, not part of the app (see design/README.md):
    "design/**",
  ]),
]);

export default eslintConfig;
