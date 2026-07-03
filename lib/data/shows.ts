import type { CastMember, Season, Show } from "@/lib/data/types";
import { getCastMock, getSeasonsMock, getShowMock } from "@/lib/mock/shows.mock";

// Phase 1: mock-backed. Phase 3(c) replaces these with real Supabase-backed
// lookups (and adds `ensureShowCached` for the TVMaze write-through) with the same signatures.
export async function getShowDetail(showId: number): Promise<Show | null> {
  return getShowMock(showId);
}

export async function getCastMembers(showId: number): Promise<CastMember[]> {
  return getCastMock(showId);
}

export async function getSeasons(showId: number): Promise<Season[]> {
  return getSeasonsMock(showId);
}
