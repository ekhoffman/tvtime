import type { SearchResult } from "@/lib/data/types";
import { getPopularShowsMock } from "@/lib/mock/popular-shows.mock";

// Phase 1: static curated mock list. Phase 3(b) replaces this with real
// TVMaze data - TVMaze exposes no review-count/vote field, so a true
// "volume of reviews" ranking isn't queryable; the closest real approach is
// filtering `/shows` (or `/schedule`) results to recent `premiered` dates,
// then ranking by `rating.average` and `weight` (TVMaze's own internal
// popularity/traffic score - the closest available volume proxy).
export async function getPopularShows(): Promise<SearchResult[]> {
  return getPopularShowsMock();
}
