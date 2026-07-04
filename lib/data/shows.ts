import { cache } from "react";
import type { CastMember, Season, Show } from "@/lib/data/types";
import { getCastMock, getSeasonsMock, getShowMock } from "@/lib/mock/shows.mock";

// Phase 1: mock-backed. Phase 3(c) replaces these with real Supabase-backed
// lookups (and adds `ensureShowCached` for the TVMaze write-through) with the same signatures.
// `getShowDetail`/`getSeasons` are wrapped in React's `cache()` since both are
// currently called independently from the show-detail layout and its nested
// page - deduping repeated same-argument calls within one request render pass
// now avoids real duplicate DB round-trips once these become live queries.
export const getShowDetail = cache(async (showId: number): Promise<Show | null> => {
  return getShowMock(showId);
});

export async function getCastMembers(showId: number): Promise<CastMember[]> {
  return getCastMock(showId);
}

export const getSeasons = cache(async (showId: number): Promise<Season[]> => {
  return getSeasonsMock(showId);
});
