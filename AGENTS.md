# TV Tracker — Agent Notes

**Stack (actual):** Vite + React 19 + React Router + TypeScript + Tailwind CSS v4, Supabase (Postgres + Auth + RLS, queried directly from the browser via `lib/supabase/client.ts`), TVMaze API (`lib/tvmaze/client.ts`) for show/episode metadata. Deployed to Cloudflare Pages. There is no `next` package anywhere in this repo — don't look for one.

Note: `tv-tracker-prd.md` and `design/README.md` describe the target as Next.js (App Router). That was the original plan; the project was actually built on Vite instead. Treat the PRD as the product/data-model spec, not a literal guide to the frontend framework.

Path alias `@/` resolves to the repo root (kept in sync across `tsconfig.json`, `vite.config.ts`, `vitest.config.ts`).

See `tv-tracker-prd.md` for the full product spec, `design/` for design references (mocks, tokens), and `docs/` for write-ups of tricky implementation bugs.
