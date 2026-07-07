import type { EpisodeDetail } from "@/lib/data/types";

// Pure, no I/O - kept out of episodes.ts so components can import this
// without pulling in that file's Supabase client too.
export function getAdjacentEpisodeIds(episode: EpisodeDetail): { prevId: number | null; nextId: number | null } {
  const idx = episode.episodeIds.indexOf(episode.id);
  return {
    prevId: idx > 0 ? episode.episodeIds[idx - 1] : null,
    nextId: idx >= 0 && idx < episode.episodeIds.length - 1 ? episode.episodeIds[idx + 1] : null,
  };
}

// Date-only comparison (matches getWatchListSections' own `airdate <= today`
// convention server-side) - an empty airdate (TVMaze hasn't scheduled one
// yet) counts as not-yet-aired too.
export function hasAired(airdate: string): boolean {
  if (!airdate) return false;
  const today = new Date().toISOString().slice(0, 10);
  return airdate <= today;
}
