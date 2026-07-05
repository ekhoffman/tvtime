#!/usr/bin/env node
// One-time backfill: re-fetches every currently-tracked show from TVMaze
// with specials=1 and force-updates its cached episodes (bypassing
// ensureShowCached's normal 7-day staleness check), so specials appear
// immediately instead of trickling in as each show's cache naturally goes
// stale over the next week. Safe to re-run.
//
// Usage: node --env-file=.env.local scripts/backfill-specials.mjs

import { createClient } from "@supabase/supabase-js";

const TVMAZE_BASE = "https://api.tvmaze.com";
const REQUEST_INTERVAL_MS = 600;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function tvMazeGet(path) {
  const res = await fetch(`${TVMAZE_BASE}${path}`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`TVMaze request failed (${res.status}): ${path}`);
  return res.json();
}

function toDateOrNull(value) {
  return value || null;
}

function stripHtml(html) {
  return (html ?? "").replace(/<[^>]+>/g, "");
}

async function backfillShow(supabase, showId) {
  const [show, episodes] = await Promise.all([tvMazeGet(`/shows/${showId}?embed[]=seasons`), tvMazeGet(`/shows/${showId}/episodes?specials=1`)]);
  await sleep(REQUEST_INTERVAL_MS);
  if (!show) throw new Error(`TVMaze has no show with id ${showId}`);

  const seasons = show._embedded.seasons;
  const seasonIdByNumber = new Map(seasons.map((s) => [s.number, s.id]));

  if (seasons.length > 0) {
    const { error } = await supabase.from("seasons").upsert(
      seasons.map((s) => ({
        id: s.id,
        show_id: show.id,
        number: s.number,
        episode_count: (episodes ?? []).filter((e) => e.season === s.number && e.type === "regular").length,
        premiered: toDateOrNull(s.premiereDate),
        poster_url: s.image?.original ?? s.image?.medium ?? null,
      })),
    );
    if (error) throw new Error(`Failed to update seasons for show ${show.id}: ${error.message}`);
  }

  const cacheableEpisodes = (episodes ?? []).filter((e) => seasonIdByNumber.has(e.season));
  if (cacheableEpisodes.length > 0) {
    const { error } = await supabase.from("episodes").upsert(
      cacheableEpisodes.map((e) => ({
        id: e.id,
        show_id: show.id,
        season_id: seasonIdByNumber.get(e.season),
        season_number: e.season,
        episode_number: e.number,
        name: e.name,
        summary: stripHtml(e.summary),
        airdate: toDateOrNull(e.airdate),
        runtime_minutes: e.runtime,
        image_url: e.image?.original ?? e.image?.medium ?? null,
        type: e.type,
        tvmaze_updated_at: new Date().toISOString(),
      })),
    );
    if (error) throw new Error(`Failed to update episodes for show ${show.id}: ${error.message}`);
  }

  return cacheableEpisodes.filter((e) => e.type !== "regular").length;
}

async function main() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secretKey = process.env.SUPABASE_SECRET_KEY;
  if (!supabaseUrl || !secretKey) {
    console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SECRET_KEY - check .env.local and pass --env-file=.env.local to node.");
    process.exit(1);
  }
  const supabase = createClient(supabaseUrl, secretKey);

  const { data: tracked, error } = await supabase.from("tracked_shows").select("show_id").is("removed_at", null);
  if (error) throw error;
  const showIds = [...new Set(tracked.map((t) => t.show_id))];
  console.log(`Backfilling specials for ${showIds.length} currently-tracked shows...`);

  let showsWithSpecials = 0;
  let totalSpecials = 0;
  let failed = 0;

  for (const [index, showId] of showIds.entries()) {
    try {
      const specialCount = await backfillShow(supabase, showId);
      if (specialCount > 0) {
        showsWithSpecials++;
        totalSpecials += specialCount;
      }
    } catch (err) {
      console.error(`  Failed show ${showId}:`, err.message);
      failed++;
    }
    if ((index + 1) % 25 === 0) {
      console.log(`  ...processed ${index + 1}/${showIds.length}`);
    }
  }

  console.log("\n--- Backfill summary ---");
  console.log(`Shows processed:       ${showIds.length}`);
  console.log(`Shows with specials:   ${showsWithSpecials}`);
  console.log(`Total specials cached: ${totalSpecials}`);
  console.log(`Failed:                ${failed}`);
}

main();
