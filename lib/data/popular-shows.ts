import type { SearchResult } from "@/lib/data/types";
import { getShowDetail } from "@/lib/data/shows";

// Real TVMaze show ids for a small curated "Popular" placeholder shelf,
// biased toward recent premieres. TVMaze has no review-count/vote field to
// rank by, and the real Discover/ranking feature is phase 2 (PRD §9) - this
// curated list stands in until then, same idea as the old mock but backed by
// real cached shows. Deliberately longer than DISPLAY_COUNT: whichever of
// the first 10 the user already tracks gets filtered out (by the caller,
// against live store state - see SearchView.tsx), and these extras backfill
// the shelf back up instead of just shrinking it.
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

// Module-level cache of the raw candidate fetch (all 15 shows, unfiltered by
// tracked status) - this list is near-static (a hardcoded id list), so
// there's no reason to re-pay ~9 requests per show (ensureShowCached +
// getShowDetail's own query batch) on every single Search tab visit, only
// for SearchView to then discard most of the result. Deliberately does NOT
// cache the tracked-status *filtering* itself (see getPopularShowCandidates'
// caller in SearchView.tsx) - tracking one of these shows should make it
// disappear from the shelf immediately, which needs a live check against the
// store, not a snapshot baked in at fetch time. The `tracked` value on each
// candidate below is still real (from getShowDetail's own authoritative
// tracked_shows lookup, same source ShowHeader uses) - the caller needs it
// once, up front, to reconcile the store the same way ShowHeader/
// EpisodeSheetContent do on their own mount (see WatchListStore's
// reconcileTrackedFromServer), since isShowTracked's own bookkeeping only
// covers sections currently loaded client-side (the live trio + whichever
// page of Watched history has been fetched) and otherwise has no way to know
// about a show tracked outside of those until something reconciles it.
let cachedCandidates: Promise<SearchResult[]> | null = null;

async function fetchCandidates(userId: string): Promise<SearchResult[]> {
  // A bad/removed id shouldn't take the whole shelf down with it - skip it
  // like any other filtered-out candidate instead.
  const shows = await Promise.all(POPULAR_SHOW_IDS.map((id) => getShowDetail(id, userId).catch(() => null)));

  return shows
    .filter((show) => show !== null)
    .sort((a, b) => (b.premiered ?? "").localeCompare(a.premiered ?? ""))
    .map((show) => ({
      id: show.id,
      name: show.name,
      posterUrl: show.posterUrl,
      network: show.network,
      year: show.year,
      tracked: show.watchStatus === "Watching",
      complete: false,
    }));
}

// Returns every candidate (unfiltered) - callers are responsible for
// excluding already-tracked shows against live store state and slicing to
// however many they want to display (see SearchView.tsx).
export function getPopularShowCandidates(userId: string): Promise<SearchResult[]> {
  if (!cachedCandidates) {
    cachedCandidates = fetchCandidates(userId).catch((err) => {
      cachedCandidates = null; // allow a retry on the next call instead of caching a failure forever
      throw err;
    });
  }
  return cachedCandidates;
}
