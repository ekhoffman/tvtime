import type { EpisodeDetail } from "@/lib/data/types";
import { getEpisodeDetailMock } from "@/lib/mock/episodes.mock";

// Phase 1: mock-backed. Phase 3(c) replaces this with a real Supabase-backed
// lookup (shared by Show Detail and the Episode Bottom Sheet) with the same signature.
export async function getEpisodeDetail(episodeId: number): Promise<EpisodeDetail | null> {
  return getEpisodeDetailMock(episodeId);
}

export function getAdjacentEpisodeIds(episode: EpisodeDetail): { prevId: number | null; nextId: number | null } {
  const idx = episode.seasonEpisodeIds.indexOf(episode.id);
  return {
    prevId: idx > 0 ? episode.seasonEpisodeIds[idx - 1] : null,
    nextId: idx >= 0 && idx < episode.seasonEpisodeIds.length - 1 ? episode.seasonEpisodeIds[idx + 1] : null,
  };
}
