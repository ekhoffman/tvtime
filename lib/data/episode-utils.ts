import type { EpisodeDetail } from "@/lib/data/types";

// Pure, environment-agnostic - kept out of episodes.ts so client components
// (e.g. EpisodeSheetContent) can import this without also pulling in that
// file's server-only Supabase client (next/headers can't be bundled client-side).
export function getAdjacentEpisodeIds(episode: EpisodeDetail): { prevId: number | null; nextId: number | null } {
  const idx = episode.seasonEpisodeIds.indexOf(episode.id);
  return {
    prevId: idx > 0 ? episode.seasonEpisodeIds[idx - 1] : null,
    nextId: idx >= 0 && idx < episode.seasonEpisodeIds.length - 1 ? episode.seasonEpisodeIds[idx + 1] : null,
  };
}
