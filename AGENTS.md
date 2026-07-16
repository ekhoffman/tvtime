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

`.env.test` (gitignored, not committed) holds `TEST_USER_EMAIL`/`TEST_USER_PASSWORD` for a dedicated Supabase auth user (`playwright-test@tvtimetravel.dev`) used for live/browser verification and the Playwright suite below. It's a real row in the production `auth.users`/`auth.identities` tables (there's no separate staging project), created directly via SQL (`crypt()`/`gen_salt('bf')` against `auth.users`, plus a matching `auth.identities` row) rather than the signup flow, so it starts pre-confirmed with no inbox needed.

It's seeded with `tracked_shows`/`watched_episodes` rows against a few real, already-cached shows (Hacks, The Pitt, Silo - picked for enough seasons/episodes to give a Show Detail page real scroll height) at roughly 50% watched each - synthetic progress, not copied from any real user's account. If this data ever needs resetting or extending, regenerate it with SQL against those two tables keyed on this user's id rather than hand-editing through the UI.

## Playwright end-to-end tests (`e2e/`)

`npm run test:e2e` (or `test:e2e:ui` for the interactive runner) runs against a real `npm run dev` server, logging in once via `e2e/global-setup.ts` (reusing the test account above) and reusing that session across every spec via `storageState`. Local only for now - no CI workflow runs this yet.

- `e2e/*.spec.ts` cover standard user activity (auth, Watch List, Show Detail, Search, Episode Sheet).
- `e2e/regressions/*.spec.ts` are regression tests for bugs that have already shipped once - e.g. `episode-image-quality.spec.ts` (issue #1) and `show-header-collapse.spec.ts` (issue #2, see `docs/collapsed-header-notes.md`). Add a new one here whenever a real bug gets fixed, rather than only fixing it and moving on.
- Every mutating test (track/untrack, mark/unmark watched) undoes its own change at the end so the seeded baseline above never drifts - but that alone isn't fully trustworthy (see below), so it's backstopped by a reset script.
- The in-app bug reporter hides itself in local dev (`import.meta.env.DEV`), so running against `npm run dev` (not a preview/prod build) means there's no risk of a test accidentally filing a real GitHub issue via its floating button.

### Resetting the test account (`e2e/reset-test-account.mjs`)

WatchListStore's mutating actions persist to Supabase as fire-and-forget promises (the UI updates optimistically, without awaiting the write) - a self-cleaning test's last action can pass its own UI assertion and then have Playwright tear down the page before that write actually lands, silently leaving the seeded baseline dirty. This happened for real (twice, in one session) and had to be fixed by hand via direct SQL both times.

`e2e/reset-test-account.mjs` restores the account to its documented baseline (Hacks/The Pitt/Silo at ~50% watched, nothing else tracked) - `npm run test:e2e:reset` runs it standalone, and `e2e/global-setup.ts` also runs it as a subprocess at the start of every `test:e2e` run, so a dirty account from a previous run never contaminates the next one.

**Safety note:** this script signs in as the test account via the public anon key (`signInWithPassword`, exactly like the app and every Playwright test already do) - it deliberately never uses a service-role key. Every query it runs is therefore subject to Postgres Row-Level Security (`supabase/schema.sql`'s `tracked_shows`/`watched_episodes` policies are scoped to `auth.uid() = user_id`), so even a bug in the script that dropped a `user_id` filter could not touch another user's rows - Postgres itself enforces that, not just careful code. It also hardcodes and re-checks the expected test account email before doing anything, refusing to run if `.env.test` ever points somewhere else. Keep any future edits to this script to that same pattern (anon key + signed-in session, never a secret key) - this account is a real row in the production database, not a separate staging project.

## Commit/push checklist

This repo has no separate CI/CD pipeline - a push to `main` is what triggers Cloudflare Pages' production deploy, so this checklist is effectively the deploy process:

1. Update or add unit tests (`lib/**/*.test.ts`) and/or Playwright specs (`e2e/`) for whatever the change actually affects - a behavior change without a test change is a gap, not a shortcut.
2. `npm run test` (Vitest) and `npm run test:e2e` (Playwright - already resets the test account at the start via global-setup.ts).
3. `npm run test:e2e:reset` once more, as a final backstop in case anything in step 2 didn't clean up after itself.
4. `npx tsc --noEmit` and `npm run lint` clean.
5. Push directly to `main` - see below for the one case that gets a PR/branch instead.

### When to actually open a PR

Only open a PR (with its own branch) for work tied to a real GitHub issue - i.e., a bug filed through the in-app bug report feature. That's the one case where a PR earns its keep: it gives the issue something to close against and a diff to reference later. Everything else (perf work, chores, test infra, refactors) skips the branch/PR ceremony entirely and goes straight to `main` once the checklist above passes - there's no other human reviewer and no CI gate to route it through, so the extra step was pure overhead.
