import type { SearchResult } from "@/lib/data/types";
import { createClient } from "@/lib/supabase/client";
import { searchShows as searchTvMazeShows } from "@/lib/tvmaze/client";

// Mirrors getShowDetail's own completion check (every aired regular episode
// watched) for a batch of tracked shows at once, rather than one round trip
// per result - cheap in practice since this only ever covers the tracked
// subset of a single search's results, not the whole catalog.
async function computeCompleteShowIds(
  supabase: ReturnType<typeof createClient>,
  userId: string,
  showIds: number[]
): Promise<Set<number>> {
  const today = new Date().toISOString().slice(0, 10);

  const [{ data: airedEpisodes }, { data: watchedRows }] = await Promise.all([
    supabase.from("episodes").select("show_id").eq("type", "regular").lte("airdate", today).in("show_id", showIds),
    supabase
      .from("watched_episodes")
      .select("show_id, episodes!inner(type, airdate)")
      .eq("user_id", userId)
      .eq("episodes.type", "regular")
      .lte("episodes.airdate", today)
      .in("show_id", showIds),
  ]);

  const airedCountByShow = new Map<number, number>();
  for (const e of airedEpisodes ?? []) airedCountByShow.set(e.show_id, (airedCountByShow.get(e.show_id) ?? 0) + 1);

  const watchedCountByShow = new Map<number, number>();
  for (const w of watchedRows ?? []) watchedCountByShow.set(w.show_id, (watchedCountByShow.get(w.show_id) ?? 0) + 1);

  const complete = new Set<number>();
  for (const showId of showIds) {
    const aired = airedCountByShow.get(showId) ?? 0;
    // aired > 0 guard: a tracked show with nothing aired yet has trivially
    // "watched everything" (0 >= 0), but that's not what "Watched" should
    // mean here.
    if (aired > 0 && (watchedCountByShow.get(showId) ?? 0) >= aired) complete.add(showId);
  }
  return complete;
}

export async function searchShows(query: string): Promise<SearchResult[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const supabase = createClient();
  const [shows, {
    data: { user },
  }] = await Promise.all([searchTvMazeShows(trimmed), supabase.auth.getUser()]);

  let trackedIds = new Set<number>();
  let completeIds = new Set<number>();
  if (user && shows.length > 0) {
    const { data } = await supabase
      .from("tracked_shows")
      .select("show_id")
      .eq("user_id", user.id)
      .is("removed_at", null)
      .in(
        "show_id",
        shows.map((s) => s.id),
      );
    trackedIds = new Set((data ?? []).map((r) => r.show_id));

    if (trackedIds.size > 0) {
      completeIds = await computeCompleteShowIds(supabase, user.id, Array.from(trackedIds));
    }
  }

  return shows.map((s) => ({
    id: s.id,
    name: s.name,
    // medium (~210x295) rather than original (~680x1000): search results are
    // small thumbnails, and skipping the full-size image avoids needing any
    // resize step (Next's image optimizer can't run on Cloudflare Workers
    // without paying for the Images product, which this app doesn't need).
    posterUrl: s.image?.medium ?? s.image?.original ?? undefined,
    network: s.network?.name ?? s.webChannel?.name ?? undefined,
    year: s.premiered ? s.premiered.slice(0, 4) : undefined,
    tracked: trackedIds.has(s.id),
    complete: completeIds.has(s.id),
  }));
}
