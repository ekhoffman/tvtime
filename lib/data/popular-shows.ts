"use server";

import type { SearchResult } from "@/lib/data/types";
import { getShowDetail } from "@/lib/data/shows";

// Real TVMaze show ids for a small curated "Popular" placeholder shelf,
// biased toward recent premieres. TVMaze has no review-count/vote field to
// rank by, and the real Discover/ranking feature is phase 2 (PRD §9) - this
// curated list stands in until then, same idea as the old mock but backed by
// real cached shows.
const POPULAR_SHOW_IDS = [
  84539, // Dutton Ranch (2026)
  60302, // Star Trek: Starfleet Academy (2026)
  45531, // The Testaments (2026)
  74442, // Margo's Got Money Troubles (2026)
  83935, // You're Killing Me (2026)
  79408, // The 'Burbs (2026)
  74839, // Half Man (2026)
  90105, // Jury Duty Presents: Company Retreat (2026)
  75637, // Imperfect Women (2026)
  80059, // The Other Bennet Sister (2026)
];

export async function getPopularShows(): Promise<SearchResult[]> {
  const shows = await Promise.all(POPULAR_SHOW_IDS.map((id) => getShowDetail(id)));

  return shows
    .filter((show) => show !== null)
    // Already-tracked shows have nothing to suggest here - Popular Shows is
    // meant to surface things to add, not restate what's already tracked.
    .filter((show) => show.watchStatus !== "Watching")
    .sort((a, b) => (b.premiered ?? "").localeCompare(a.premiered ?? ""))
    .map((show) => ({
      id: show.id,
      name: show.name,
      posterUrl: show.posterUrl,
      network: show.network,
      year: show.year,
      tracked: false,
    }));
}
