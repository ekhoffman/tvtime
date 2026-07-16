# TV Tracker — Agent Notes

**Stack (actual):** Vite + React 19 + React Router + TypeScript + Tailwind CSS v4, Supabase (Postgres + Auth + RLS, queried directly from the browser via `lib/supabase/client.ts`), TVMaze API (`lib/tvmaze/client.ts`) for show/episode metadata. Deployed to Cloudflare Pages. There is no `next` package anywhere in this repo — don't look for one.

Note: `tv-tracker-prd.md` and `design/README.md` describe the target as Next.js (App Router). That was the original plan; the project was actually built on Vite instead. Treat the PRD as the product/data-model spec, not a literal guide to the frontend framework.

Path alias `@/` resolves to the repo root (kept in sync across `tsconfig.json`, `vite.config.ts`, `vitest.config.ts`).

See `tv-tracker-prd.md` for the full product spec, `design/` for design references (mocks, tokens), and `docs/` for write-ups of tricky implementation bugs.

## Automated bug-fix agent (`claude-fix` workflow)

`.github/workflows/claude-fix.yml` runs Claude Code automatically when the `claude-fix` label is added to a GitHub issue - this is how bug reports filed through the in-app bug report feature get picked up for an automated fix attempt. If you are running as that automated agent, follow these constraints in addition to everything else in this file:

- Never push directly to `main` - work only on the branch the action creates for you.
- Do not modify `.github/workflows/**`, `package.json`, `package-lock.json`, or `supabase/schema.sql` unless the fix genuinely requires it - if it does, explain why in the PR description.
- Run `npm run lint` and `npx tsc --noEmit` before opening the PR; fix anything they surface in your own change before finishing.
- Open the pull request as a **draft**, with a two-part description: a plain-language "What changed and why" section a non-engineer could read, followed by a "Code changes" section with technical detail.
- If you cannot confidently fix the issue (unclear repro, needs a product decision, etc.), say so in a comment on the issue instead of guessing or opening a low-confidence PR.

## Test account

`.env.test` (gitignored, not committed) holds `TEST_USER_EMAIL`/`TEST_USER_PASSWORD` for a dedicated Supabase auth user (`playwright-test@tvtimetravel.dev`) used for live/browser verification and future Playwright tests. It's a real row in the production `auth.users`/`auth.identities` tables (there's no separate staging project), created directly via SQL (`crypt()`/`gen_salt('bf')` against `auth.users`, plus a matching `auth.identities` row) rather than the signup flow, so it starts pre-confirmed with no inbox needed.

It's seeded with `tracked_shows`/`watched_episodes` rows against a few real, already-cached shows (Hacks, The Pitt, Silo - picked for enough seasons/episodes to give a Show Detail page real scroll height) at roughly 50% watched each - synthetic progress, not copied from any real user's account. If this data ever needs resetting or extending (e.g. a Playwright suite wants a specific state), regenerate it with SQL against those two tables keyed on this user's id rather than hand-editing through the UI.
