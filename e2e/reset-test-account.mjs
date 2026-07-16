#!/usr/bin/env node
// Restores the seeded Playwright test account (see AGENTS.md's "Test
// account" section) to its known baseline: Hacks/The Pitt/Silo tracked at
// ~50% watched, nothing else tracked. Run this whenever the account has
// drifted - e.g. a test failed partway through its own self-cleaning step,
// or a mutating action's fire-and-forget Supabase write never completed
// before the page closed (see waitForPersistence's comment in fixtures.ts;
// this happened for real twice in one session and had to be fixed by hand
// via direct SQL both times).
//
// Usage: node e2e/reset-test-account.mjs
//
// SAFETY: this signs in AS the test account via the public anon key
// (signInWithPassword, exactly like the app itself and every Playwright test
// already do) - it deliberately never uses a service-role/secret key. Every
// query below runs under Postgres Row-Level Security (see
// supabase/schema.sql's "Users manage their own tracked shows"/"watched
// episodes" policies, both scoped to auth.uid() = user_id), so even a bug in
// this script that dropped a user_id filter could not touch another user's
// rows - Postgres itself would refuse it. This account is a real row in the
// production auth.users table (there's no separate staging project), so that
// backstop matters here more than it would against a true test database.

import path from "node:path";
import { fileURLToPath } from "node:url";
import { config as loadEnv } from "dotenv";
import { createClient } from "@supabase/supabase-js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");
loadEnv({ path: path.join(repoRoot, ".env.local") });
loadEnv({ path: path.join(repoRoot, ".env.test") });

// Hardcoded, not read from env - this script should refuse to run against
// anything else even if .env.test is ever misconfigured to point elsewhere.
const EXPECTED_TEST_EMAIL = "playwright-test@tvtimetravel.dev";

const SEEDED_SHOW_IDS = {
  hacks: 54914,
  thePitt: 75632,
  silo: 38052,
};

export async function resetTestAccount() {
  const supabaseUrl = process.env.VITE_SUPABASE_URL;
  const anonKey = process.env.VITE_SUPABASE_PUBLISHABLE_KEY;
  const email = process.env.TEST_USER_EMAIL;
  const password = process.env.TEST_USER_PASSWORD;

  if (!supabaseUrl || !anonKey) {
    throw new Error("Missing VITE_SUPABASE_URL/VITE_SUPABASE_PUBLISHABLE_KEY - check .env.local.");
  }
  if (!email || !password) {
    throw new Error("Missing TEST_USER_EMAIL/TEST_USER_PASSWORD - check .env.test.");
  }
  if (email !== EXPECTED_TEST_EMAIL) {
    throw new Error(
      `.env.test's TEST_USER_EMAIL ("${email}") doesn't match the expected test account (` +
        `"${EXPECTED_TEST_EMAIL}") - refusing to run against an unexpected account.`,
    );
  }

  const supabase = createClient(supabaseUrl, anonKey);
  const { data: signInData, error: signInError } = await supabase.auth.signInWithPassword({ email, password });
  if (signInError) throw new Error(`Sign-in failed: ${signInError.message}`);

  const userId = signInData.user.id;
  // Belt-and-braces re-check against the actual authenticated session, not
  // just the env var used to request it.
  if (signInData.user.email !== EXPECTED_TEST_EMAIL) {
    throw new Error(`Signed-in session email ("${signInData.user.email}") doesn't match the expected test account.`);
  }

  for (const [key, showId] of Object.entries(SEEDED_SHOW_IDS)) {
    const { data: episodes, error: episodesError } = await supabase
      .from("episodes")
      .select("id")
      .eq("show_id", showId)
      .eq("type", "regular")
      .order("season_number", { ascending: true })
      .order("episode_number", { ascending: true });
    if (episodesError) throw new Error(`Failed to fetch episodes for ${key}: ${episodesError.message}`);

    const half = Math.floor(episodes.length / 2);
    const watchedIds = episodes.slice(0, half).map((e) => e.id);

    // RLS-scoped to this signed-in user - see this file's header comment.
    const { error: deleteError } = await supabase.from("watched_episodes").delete().eq("user_id", userId).eq("show_id", showId);
    if (deleteError) throw new Error(`Failed to clear watched_episodes for ${key}: ${deleteError.message}`);

    if (watchedIds.length > 0) {
      const { error: insertError } = await supabase.from("watched_episodes").insert(
        watchedIds.map((episodeId) => ({
          user_id: userId,
          episode_id: episodeId,
          show_id: showId,
          watched_at: new Date().toISOString(),
          watch_count: 1,
        })),
      );
      if (insertError) throw new Error(`Failed to seed watched_episodes for ${key}: ${insertError.message}`);
    }

    // rewatch_started_at reset to null too - a test that starts a rewatch
    // (see e2e/regressions/show-level-rewatch.spec.ts) and fails partway
    // through its own cleanup would otherwise leave a stale boundary behind,
    // silently affecting how future runs' watched_episodes rows classify.
    const { error: trackError } = await supabase
      .from("tracked_shows")
      .upsert({ user_id: userId, show_id: showId, removed_at: null, rewatch_started_at: null }, { onConflict: "user_id,show_id" });
    if (trackError) throw new Error(`Failed to re-track ${key}: ${trackError.message}`);

    console.log(`${key}: reset to ${watchedIds.length}/${episodes.length} watched, tracked.`);
  }

  // Untrack anything else this account picked up (e.g. search.spec.ts's
  // Severance) - a fresh baseline should only ever have the three shows above.
  const seededIds = Object.values(SEEDED_SHOW_IDS);
  const { data: extraTracked, error: extraError } = await supabase
    .from("tracked_shows")
    .select("show_id")
    .eq("user_id", userId)
    .is("removed_at", null)
    .not("show_id", "in", `(${seededIds.join(",")})`);
  if (extraError) throw new Error(`Failed to check for extra tracked shows: ${extraError.message}`);

  if (extraTracked.length > 0) {
    const extraIds = extraTracked.map((r) => r.show_id);
    const { error: untrackError } = await supabase
      .from("tracked_shows")
      .update({ removed_at: new Date().toISOString() })
      .eq("user_id", userId)
      .in("show_id", extraIds);
    if (untrackError) throw new Error(`Failed to untrack extras: ${untrackError.message}`);
    console.log(`Untracked ${extraIds.length} extra show(s): ${extraIds.join(", ")}`);
  }

  console.log("Test account reset complete.");
}

// Only run automatically when invoked directly (`node e2e/reset-test-account.mjs`),
// not when imported by global-setup.ts.
if (import.meta.url === `file://${process.argv[1]}`) {
  resetTestAccount().catch((err) => {
    console.error(err.message);
    process.exit(1);
  });
}
