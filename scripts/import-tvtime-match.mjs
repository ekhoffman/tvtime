#!/usr/bin/env node
// One-time TV Time import, step 1: match every show in the Chrome extension
// export ("TV Time Out") to a TVMaze show ID, then report + write an
// intermediate JSON. No database write here yet — Supabase isn't wired up
// in this repo. Once it is, a follow-up step consumes the output file to
// create tracked_shows / watched_episodes rows per PRD §8.
//
// Usage: node scripts/import-tvtime-match.mjs <path-to-tvtime-series-export.json>

import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const TVMAZE_BASE = "https://api.tvmaze.com";
const REQUEST_INTERVAL_MS = 600; // ~16.6 req/10s, under TVMaze's 20 req/10s limit

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function tvMazeGet(url) {
  const res = await fetch(url, { redirect: "follow" });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`TVMaze request failed (${res.status}): ${url}`);
  const text = await res.text();
  return text ? JSON.parse(text) : null;
}

async function lookupByTvdb(tvdbId) {
  return tvMazeGet(`${TVMAZE_BASE}/lookup/shows?thetvdb=${tvdbId}`);
}

async function searchByTitle(title) {
  return tvMazeGet(`${TVMAZE_BASE}/singlesearch/shows?q=${encodeURIComponent(title)}`);
}

// Franchise/format shows (Taskmaster, Bake Off, MasterChef, ...) are licensed
// to many countries; TVMaze often lists the local version under the bare
// title with no country marker, so a title-fallback match can silently land
// on the wrong country's show. When the TV Time title carries a country
// qualifier like "(AU)", cross-check it against the matched show's
// network/webChannel country and flag a mismatch for manual review.
const COUNTRY_QUALIFIERS = {
  AU: "Australia",
  NZ: "New Zealand",
  UK: "United Kingdom",
  US: "United States",
  CA: "Canada",
  IE: "Ireland",
  ZA: "South Africa",
};

function extractCountryQualifier(title) {
  const match = title.match(/\(([A-Z]{2})\)\s*$/);
  if (!match) return null;
  return COUNTRY_QUALIFIERS[match[1]] ?? null;
}

function getShowCountry(tvMazeShow) {
  return (
    tvMazeShow?.network?.country?.name ?? tvMazeShow?.webChannel?.country?.name ?? null
  );
}

function checkCountryMismatch(title, tvMazeShow) {
  const expectedCountry = extractCountryQualifier(title);
  if (!expectedCountry || !tvMazeShow) return false;
  const actualCountry = getShowCountry(tvMazeShow);
  return actualCountry !== null && actualCountry !== expectedCountry;
}

function collectWatchedEpisodes(show) {
  const episodes = [];
  for (const season of show.seasons ?? []) {
    for (const ep of season.episodes ?? []) {
      if (!ep.is_watched) continue;
      episodes.push({
        seasonNumber: season.number,
        episodeNumber: ep.number,
        name: ep.name,
        watchedAt: ep.watched_at,
        watchCount: ep.watched_count > 0 ? ep.watched_count : 1,
        tvdbEpisodeId: ep.id?.tvdb ?? null,
      });
    }
  }
  return episodes;
}

async function main() {
  const inputPath = process.argv[2];
  if (!inputPath) {
    console.error("Usage: node scripts/import-tvtime-match.mjs <path-to-export.json>");
    process.exit(1);
  }

  const raw = await readFile(inputPath, "utf-8");
  const shows = JSON.parse(raw);
  console.log(`Loaded ${shows.length} shows from ${inputPath}`);

  const results = [];
  let matchedByTvdb = 0;
  let matchedByFallback = 0;
  let unmatched = 0;
  let countryMismatches = 0;
  let totalWatchedEpisodes = 0;

  for (const [index, show] of shows.entries()) {
    const tvdbId = show.id?.tvdb ?? null;
    const watchedEpisodes = collectWatchedEpisodes(show);
    totalWatchedEpisodes += watchedEpisodes.length;

    let tvMazeShow = null;
    let matchMethod = "unmatched";

    if (tvdbId) {
      tvMazeShow = await lookupByTvdb(tvdbId);
      await sleep(REQUEST_INTERVAL_MS);
      if (tvMazeShow) matchMethod = "tvdb";
    }

    if (!tvMazeShow) {
      tvMazeShow = await searchByTitle(show.title);
      await sleep(REQUEST_INTERVAL_MS);
      if (tvMazeShow) matchMethod = "title-fallback";
    }

    if (matchMethod === "tvdb") matchedByTvdb++;
    else if (matchMethod === "title-fallback") matchedByFallback++;
    else unmatched++;

    const countryMismatch = checkCountryMismatch(show.title, tvMazeShow);
    if (countryMismatch) countryMismatches++;

    results.push({
      tvTimeUuid: show.uuid,
      tvTimeTitle: show.title,
      tvdbId,
      matchMethod,
      tvMazeId: tvMazeShow?.id ?? null,
      tvMazeName: tvMazeShow?.name ?? null,
      tvMazeCountry: getShowCountry(tvMazeShow),
      countryMismatch,
      needsManualReview: matchMethod !== "tvdb" || countryMismatch,
      watchedEpisodes,
    });

    if ((index + 1) % 25 === 0) {
      console.log(`  ...processed ${index + 1}/${shows.length}`);
    }
  }

  // Derived from the input filename (not a fixed name) so running this
  // against multiple people's exports in the same directory doesn't clobber
  // each other's report - this bit a real import (silently overwrote one
  // user's report with another's) before this fix.
  const inputBasename = path.basename(inputPath, path.extname(inputPath));
  const outputPath = path.join(path.dirname(inputPath), `${inputBasename}-match-report.json`);
  await writeFile(outputPath, JSON.stringify(results, null, 2));

  console.log("\n--- Match summary ---");
  console.log(`Total shows:            ${shows.length}`);
  console.log(`Matched via TVDB ID:    ${matchedByTvdb}`);
  console.log(`Matched via fallback:   ${matchedByFallback} (needs manual review)`);
  console.log(`Unmatched:              ${unmatched} (needs manual review)`);
  console.log(`Country mismatches:     ${countryMismatches} (needs manual review)`);
  console.log(`Total watched episodes: ${totalWatchedEpisodes}`);
  console.log(`\nWrote ${outputPath}`);
}

main();
