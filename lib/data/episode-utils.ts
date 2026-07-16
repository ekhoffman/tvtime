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

// Today as a date-only string (UTC), the shared "has this aired" convention
// used both for in-memory filtering (hasAired) and as a raw query param
// where a boolean filter doesn't apply (e.g. Supabase `.lte("airdate", ...)`).
export function today(): string {
  return new Date().toISOString().slice(0, 10);
}

// An empty airdate (TVMaze hasn't scheduled one yet) counts as not-yet-aired too.
export function hasAired(airdate: string): boolean {
  if (!airdate) return false;
  return airdate <= today();
}
