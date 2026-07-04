import type { SearchResult } from "@/lib/data/types";
import { getCatalogEntry } from "@/lib/mock/show-catalog.mock";

// A small curated stand-in for "recent, well-regarded shows" - a fixed subset
// (by id, in this display order) of the shared show catalog, not a separately
// hand-authored list. See lib/data/popular-shows.ts for the intended
// real-data replacement.
const POPULAR_SHOW_IDS = [12, 14, 15, 4, 10, 3];

export async function getPopularShowsMock(): Promise<SearchResult[]> {
  return POPULAR_SHOW_IDS.map(getCatalogEntry);
}
