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

// Today as a date-only string in the viewer's *local* calendar day, the
// shared "has this aired" convention used both for in-memory filtering
// (hasAired) and as a raw query param where a boolean filter doesn't apply
// (e.g. Supabase `.lte("airdate", ...)`).
//
// Deliberately NOT `new Date().toISOString().slice(0, 10)` - that's UTC, and
// this whole app only ever runs client-side in the browser (see AGENTS.md),
// so "today" needs to match the calendar day the viewer is actually living
// in. For anyone west of UTC (all of the Americas), toISOString() rolls over
// to tomorrow's date hours before local midnight - e.g. 8pm PT is already
// 3am UTC the next day - which made an episode airing tomorrow (in the
// viewer's own timezone) read as already-aired the evening before. Filed as
// a live bug report: two shows (Lioness, Vigil) with tomorrow's airdate
// showing up as watchable on the Watch List this evening.
export function today(): string {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

// An empty airdate (TVMaze hasn't scheduled one yet) counts as not-yet-aired too.
export function hasAired(airdate: string): boolean {
  if (!airdate) return false;
  return airdate <= today();
}
