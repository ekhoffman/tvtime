import type { SearchResult } from "@/lib/data/types";
import { searchShowsMock } from "@/lib/mock/search.mock";

// Phase 1: filters a static mock catalog. Phase 3(b) replaces this with a real
// TVMaze `/search/shows` call with the same signature.
export async function searchShows(query: string): Promise<SearchResult[]> {
  return searchShowsMock(query);
}
