import type { SearchResult } from "@/lib/data/types";
import { getShowDetail } from "@/lib/data/shows";

// Real TVMaze show ids for a small curated "Popular" placeholder shelf,
// biased toward recent premieres. TVMaze has no review-count/vote field to
// rank by, and the real Discover/ranking feature is phase 2 (PRD §9) - this
// curated list stands in until then, same idea as the old mock but backed by
// real cached shows. Deliberately longer than DISPLAY_COUNT: whichever of
// the first 10 the user already tracks gets filtered out below, and these
// extras backfill the shelf back up instead of just shrinking it.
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
  80725, // Task (2025)
  53777, // Landman (2024)
  75632, // The Pitt (2025)
  75030, // Paradise (2025)
  68408, // Dept. Q (2025)
];

const DISPLAY_COUNT = 10;

export async function getPopularShows(): Promise<SearchResult[]> {
  // A bad/removed id shouldn't take the whole shelf down with it - skip it
  // like any other filtered-out candidate instead.
  const shows = await Promise.all(POPULAR_SHOW_IDS.map((id) => getShowDetail(id).catch(() => null)));

  return shows
    .filter((show) => show !== null)
    // Already-tracked shows have nothing to suggest here - Popular Shows is
    // meant to surface things to add, not restate what's already tracked.
    .filter((show) => show.watchStatus !== "Watching")
    .sort((a, b) => (b.premiered ?? "").localeCompare(a.premiered ?? ""))
    .slice(0, DISPLAY_COUNT)
    .map((show) => ({
      id: show.id,
      name: show.name,
      posterUrl: show.posterUrl,
      network: show.network,
      year: show.year,
      tracked: false,
      complete: false,
    }));
}
