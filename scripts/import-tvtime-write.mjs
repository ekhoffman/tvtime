#!/usr/bin/env node
// One-time TV Time import, step 2: write the match report's output
// (scripts/import-tvtime-match.mjs) into the real database for one user.
// Per PRD §8: creates tracked_shows + watched_episodes rows, idempotent
// (safe to re-run - everything upserts on the tables' real unique keys), and
// prints a summary at the end.
//
// Uses the Supabase Secret key (service_role) since this runs standalone,
// outside any logged-in browser session, so there's no RLS-satisfying
// user session to write through - the secret key bypasses RLS entirely.
// Never share this key's value; only its env var name lives in this file.
//
// Usage:
//   node --env-file=.env.local scripts/import-tvtime-write.mjs \
//     --email=you@example.com --report=tmp/tvtimeout/import-match-report.json

import { readFile } from "node:fs/promises";
import { createClient } from "@supabase/supabase-js";

const TVMAZE_BASE = "https://api.tvmaze.com";
const REQUEST_INTERVAL_MS = 600;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function parseArgs() {
  const args = Object.fromEntries(
    process.argv.slice(2).map((arg) => {
      const [key, value] = arg.replace(/^--/, "").split("=");
      return [key, value];
    }),
  );
  if (!args.email || !args.report) {
    console.error("Usage: node --env-file=.env.local scripts/import-tvtime-write.mjs --email=you@example.com --report=path/to/import-match-report.json");
    process.exit(1);
  }
  return args;
}

function stripHtml(html) {
  return (html ?? "").replace(/<[^>]+>/g, "");
}

// TVMaze sometimes sends "" instead of null for a date field (seen on e.g.
// Firefly's episode airdates) - Postgres date columns reject "" outright.
function toDateOrNull(value) {
  return value || null;
}

async function tvMazeGet(path) {
  const res = await fetch(`${TVMAZE_BASE}${path}`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`TVMaze request failed (${res.status}): ${path}`);
  return res.json();
}

// Mirrors lib/data/shows.ts's resolveDisplayName - see that file for why
// (franchise/format shows like Taskmaster AU share their exact bare name
// with the original TVMaze-side, with no built-in disambiguation).
async function resolveDisplayName(full) {
  const countryCode = full.network?.country?.code ?? full.webChannel?.country?.code;
  if (!countryCode) return full.name;

  const results = await tvMazeGet(`/search/shows?q=${encodeURIComponent(full.name)}`);
  await sleep(REQUEST_INTERVAL_MS);
  const hasCollision = (results ?? []).some(
    (r) => r.show.id !== full.id && r.show.name.toLowerCase() === full.name.toLowerCase(),
  );
  return hasCollision ? `${full.name} (${countryCode})` : full.name;
}

// Mirrors lib/data/shows.ts's ensureShowCached - duplicated rather than
// imported since this plain Node script runs outside Next.js and can't use
// that file's cookie-based Supabase server client or React's cache().
async function ensureShowCached(supabase, showId) {
  const { data: existing } = await supabase.from("shows").select("id").eq("id", showId).maybeSingle();
  if (existing) return; // one-time import - trust whatever's already cached, no staleness check needed

  const full = await tvMazeGet(`/shows/${showId}?embed[]=seasons&embed[]=episodes`);
  await sleep(REQUEST_INTERVAL_MS);
  if (!full) throw new Error(`TVMaze has no show with id ${showId}`);

  const displayName = await resolveDisplayName(full);

  const { error: showError } = await supabase.from("shows").upsert({
    id: full.id,
    name: displayName,
    status: full.status,
    network: full.network?.name ?? full.webChannel?.name ?? null,
    premiered: toDateOrNull(full.premiered),
    ended: toDateOrNull(full.ended),
    runtime_minutes: full.averageRuntime,
    genres: full.genres,
    summary: stripHtml(full.summary),
    poster_url: full.image?.original ?? full.image?.medium ?? null,
    backdrop_url: full.image?.original ?? null,
    tvmaze_updated_at: new Date().toISOString(),
  });
  if (showError) throw new Error(`Failed to cache show ${full.id}: ${showError.message}`);

  const seasons = full._embedded.seasons;
  const episodes = full._embedded.episodes;
  const seasonIdByNumber = new Map(seasons.map((s) => [s.number, s.id]));

  if (seasons.length > 0) {
    const { error } = await supabase.from("seasons").upsert(
      seasons.map((s) => ({
        id: s.id,
        show_id: full.id,
        number: s.number,
        episode_count: episodes.filter((e) => e.season === s.number).length,
        premiered: toDateOrNull(s.premiereDate),
        poster_url: s.image?.original ?? s.image?.medium ?? null,
      })),
    );
    if (error) throw new Error(`Failed to cache seasons for show ${full.id}: ${error.message}`);
  }

  const cacheableEpisodes = episodes.filter((e) => seasonIdByNumber.has(e.season));
  if (cacheableEpisodes.length > 0) {
    const { error } = await supabase.from("episodes").upsert(
      cacheableEpisodes.map((e) => ({
        id: e.id,
        show_id: full.id,
        season_id: seasonIdByNumber.get(e.season),
        season_number: e.season,
        episode_number: e.number,
        name: e.name,
        summary: stripHtml(e.summary),
        airdate: toDateOrNull(e.airdate),
        runtime_minutes: e.runtime,
        image_url: e.image?.original ?? e.image?.medium ?? null,
        tvmaze_updated_at: new Date().toISOString(),
      })),
    );
    if (error) throw new Error(`Failed to cache episodes for show ${full.id}: ${error.message}`);
  }
}

async function main() {
  const { email, report: reportPath } = parseArgs();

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

  const report = JSON.parse(await readFile(reportPath, "utf-8"));
  const importable = report.filter((r) => !r.needsManualReview);
  console.log(`Importing ${importable.length} shows for ${email} (${report.length - importable.length} flagged for manual review, skipped)`);

  let showsImported = 0;
  let episodesImported = 0;
  let showsSkipped = 0;

  for (const [index, show] of importable.entries()) {
    try {
      await ensureShowCached(supabase, show.tvMazeId);

      const { data: episodeRows } = await supabase
        .from("episodes")
        .select("id, season_number, episode_number")
        .eq("show_id", show.tvMazeId);
      const episodeIdByCode = new Map((episodeRows ?? []).map((e) => [`${e.season_number}x${e.episode_number}`, e.id]));

      // Keyed by episode_id (not pushed straight to an array): a Postgres
      // upsert can't touch the same conflict target twice in one statement,
      // and some exports have more than one source row map to the same
      // TVMaze episode (e.g. a season/episode renumbering) - keep whichever
      // has the higher watch count when that happens.
      const watchedByEpisodeId = new Map();
      for (const ep of show.watchedEpisodes) {
        const episodeId = episodeIdByCode.get(`${ep.seasonNumber}x${ep.episodeNumber}`);
        if (!episodeId) continue; // TVMaze's current episode list no longer has this one (renumbered/removed) - skip
        const watchCount = ep.watchCount || 1;
        const existing = watchedByEpisodeId.get(episodeId);
        if (existing && existing.watch_count >= watchCount) continue;
        watchedByEpisodeId.set(episodeId, {
          user_id: user.id,
          episode_id: episodeId,
          show_id: show.tvMazeId,
          watched_at: new Date(ep.watchedAt).toISOString(),
          watch_count: watchCount,
        });
      }
      const watchedRowsToInsert = Array.from(watchedByEpisodeId.values());

      const earliestWatchedAt = show.watchedEpisodes.reduce(
        (earliest, ep) => (ep.watchedAt < earliest ? ep.watchedAt : earliest),
        show.watchedEpisodes[0]?.watchedAt ?? new Date().toISOString(),
      );

      const { error: trackError } = await supabase
        .from("tracked_shows")
        .upsert(
          { user_id: user.id, show_id: show.tvMazeId, added_at: new Date(earliestWatchedAt).toISOString(), removed_at: null },
          { onConflict: "user_id,show_id" },
        );
      if (trackError) throw trackError;

      if (watchedRowsToInsert.length > 0) {
        const { error: watchedError } = await supabase
          .from("watched_episodes")
          .upsert(watchedRowsToInsert, { onConflict: "user_id,episode_id" });
        if (watchedError) throw watchedError;
      }

      showsImported++;
      episodesImported += watchedRowsToInsert.length;
    } catch (err) {
      console.error(`  Failed to import "${show.tvTimeTitle}" (tvMazeId ${show.tvMazeId}):`, err.message);
      showsSkipped++;
    }

    if ((index + 1) % 25 === 0) {
      console.log(`  ...processed ${index + 1}/${importable.length}`);
    }
  }

  console.log("\n--- Import summary ---");
  console.log(`Shows imported:          ${showsImported}`);
  console.log(`Episodes imported:       ${episodesImported}`);
  console.log(`Shows failed/skipped:    ${showsSkipped}`);
  console.log(`Shows needing manual review (not imported): ${report.length - importable.length}`);
}

main();
