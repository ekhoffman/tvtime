#!/usr/bin/env node
// One-time cleanup: TV Time's per-show "stop watching" status wasn't carried
// through import-tvtime-match.mjs/import-tvtime-write.mjs, so shows marked
// `status: "stopped"` in a user's export got imported into the Watch List
// like any other tracked show. This reads the original export + its match
// report, resolves `stopped` shows to tvMazeId, and hard-deletes their
// watched_episodes + tracked_shows rows for that user.
//
// Usage:
//   node --env-file=.env.local scripts/cleanup-stopped-shows.mjs \
//     --email=you@example.com --series=path/to/export.json --report=path/to/match-report.json [--dry-run]

import { readFile } from "node:fs/promises";
import { createClient } from "@supabase/supabase-js";

function parseArgs() {
  const args = Object.fromEntries(
    process.argv.slice(2).map((arg) => {
      const [key, value] = arg.replace(/^--/, "").split("=");
      return [key, value ?? true];
    }),
  );
  if (!args.email || !args.series || !args.report) {
    console.error(
      "Usage: node --env-file=.env.local scripts/cleanup-stopped-shows.mjs --email=you@example.com --series=path/to/export.json --report=path/to/match-report.json [--dry-run]",
    );
    process.exit(1);
  }
  return args;
}

async function main() {
  const { email, series: seriesPath, report: reportPath, "dry-run": dryRun } = parseArgs();

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secretKey = process.env.SUPABASE_SECRET_KEY;
  if (!supabaseUrl || !secretKey) {
    console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SECRET_KEY - check .env.local and pass --env-file=.env.local to node.");
    process.exit(1);
  }
  const supabase = createClient(supabaseUrl, secretKey);

  const { data: userList, error: userError } = await supabase.auth.admin.listUsers();
  if (userError) throw userError;
  const user = userList.users.find((u) => u.email === email);
  if (!user) {
    console.error(`No user found with email ${email}`);
    process.exit(1);
  }

  const series = JSON.parse(await readFile(seriesPath, "utf-8"));
  const report = JSON.parse(await readFile(reportPath, "utf-8"));
  const reportByUuid = new Map(report.map((r) => [r.tvTimeUuid, r]));

  const stopped = series.filter((s) => s.status === "stopped");
  const showIds = [];
  for (const show of stopped) {
    const match = reportByUuid.get(show.uuid);
    if (!match || match.tvMazeId === null) {
      console.warn(`  Skipping "${show.title}" - no resolved tvMazeId in match report`);
      continue;
    }
    showIds.push(match.tvMazeId);
  }

  console.log(`${email}: ${stopped.length} shows marked "stopped", ${showIds.length} resolved to a tvMazeId`);
  if (showIds.length === 0) return;

  if (dryRun) {
    console.log("Dry run - no rows deleted.");
    return;
  }

  // watched_episodes carries show_id directly (see supabase/schema.sql's
  // migration section) - no need to page through `episodes` to resolve
  // episode_id -> show_id first, which is what silently truncated at
  // Supabase's default 1000-row cap and nearly left most rows undeleted.
  const { error: watchedError, count: deletedWatched } = await supabase
    .from("watched_episodes")
    .delete({ count: "exact" })
    .eq("user_id", user.id)
    .in("show_id", showIds);
  if (watchedError) throw new Error(`Failed to delete watched_episodes: ${watchedError.message}`);

  const { error: trackedError, count: deletedTracked } = await supabase
    .from("tracked_shows")
    .delete({ count: "exact" })
    .eq("user_id", user.id)
    .in("show_id", showIds);
  if (trackedError) throw new Error(`Failed to delete tracked_shows: ${trackedError.message}`);

  console.log(`Deleted ${deletedWatched ?? 0} watched_episodes rows and ${deletedTracked ?? 0} tracked_shows rows for ${email}.`);
}

main();
