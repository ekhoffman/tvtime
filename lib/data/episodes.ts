import type { EpisodeDetail } from "@/lib/data/types";
import { createClient } from "@/lib/supabase/client";
import { toOriginalTvMazeImage } from "@/lib/tvmaze/image";

// Module-level, session-lifetime cache keyed by user+episode - lets the
// Episode Sheet show a prefetched neighbor instantly (see
// components/episode-sheet/useEpisodeDetail.ts) instead of blocking on a
// fresh round trip every time someone swipes. Deliberately not the source of
// truth: getEpisodeDetail always still hits Supabase and overwrites this, so
// a cache hit is only ever a placeholder-while-refreshing, never stale
// watched/tracked state left standing.
const detailCache = new Map<string, EpisodeDetail>();
const warmedImageUrls = new Set<string>();

function cacheKey(episodeId: number, userId: string) {
  return `${userId}:${episodeId}`;
}

export function getCachedEpisodeDetail(episodeId: number, userId: string): EpisodeDetail | undefined {
  return detailCache.get(cacheKey(episodeId, userId));
}

// Fire-and-forget: warms both the data cache above and the browser's own
// image cache, so that by the time someone actually swipes to a prefetched
// neighbor, its still photo is already decoded rather than starting its
// download only on navigation.
export function prefetchEpisodeDetail(episodeId: number, userId: string): void {
  getEpisodeDetail(episodeId, userId).then((detail) => {
    if (!detail?.imageUrl) return;
    // Warm the same full-resolution URL EpisodeSheetContent actually renders
    // (see toOriginalTvMazeImage) - warming the cached medium URL instead
    // would leave the browser's image cache cold for what's really
    // requested on navigation, defeating the point of prefetching.
    const url = toOriginalTvMazeImage(detail.imageUrl);
    if (!warmedImageUrls.has(url)) {
      warmedImageUrls.add(url);
      new Image().src = url;
    }
  });
}

export async function getEpisodeDetail(episodeId: number, userId: string): Promise<EpisodeDetail | null> {
  const supabase = createClient();

  const { data: episode } = await supabase.from("episodes").select("*, shows(name)").eq("id", episodeId).maybeSingle();
  if (!episode) return null;

  // A regular episode's dots/swipe adjacency is the show's full run (every
  // season back to back), not just its own season - navigating past the
  // last episode of one season continues into the next. Specials share a
  // season_id with whatever real season TVMaze logged them under, but
  // they're shown in their own group on Show Detail (see getSeasons) - so
  // their own adjacency is among other specials for this show (by airdate,
  // since they're unnumbered), not season_id. Filtering regular episodes to
  // type="regular" here too keeps specials from sneaking into a regular
  // episode's carousel via a shared season_id.
  //
  // This, the watched-row lookup, and the tracked-status lookup all only
  // need `episode`, not each other, so they run as one round trip rather
  // than several. showTracked is a fresh, authoritative signal - see
  // EpisodeDetail's showTracked field.
  const [{ data: showEpisodes }, { data: watchedRow }, { data: tracked }] = await Promise.all([
    episode.type === "regular"
      ? supabase
          .from("episodes")
          .select("id")
          .eq("show_id", episode.show_id)
          .eq("type", "regular")
          .order("season_number")
          .order("episode_number")
      : supabase.from("episodes").select("id").eq("show_id", episode.show_id).neq("type", "regular").order("airdate"),
    supabase.from("watched_episodes").select("watch_count").eq("user_id", userId).eq("episode_id", episodeId).maybeSingle(),
    supabase.from("tracked_shows").select("id").eq("user_id", userId).eq("show_id", episode.show_id).is("removed_at", null).maybeSingle(),
  ]);

  const watched = Boolean(watchedRow);
  const watchCount = watchedRow?.watch_count ?? 0;

  const detail: EpisodeDetail = {
    id: episode.id,
    showId: episode.show_id,
    seasonId: episode.season_id,
    seasonNumber: episode.season_number,
    episodeNumber: episode.episode_number,
    name: episode.name,
    summary: episode.summary ?? "",
    airdate: episode.airdate ?? "",
    airstamp: episode.airstamp ?? undefined,
    imageUrl: episode.image_url ?? undefined,
    isSpecial: episode.type !== "regular",
    imdbId: episode.imdb_id ?? undefined,
    imdbCheckedAt: episode.imdb_checked_at ?? undefined,
    watched,
    watchCount,
    showName: (episode.shows as unknown as { name: string } | null)?.name ?? "",
    episodeIds: (showEpisodes ?? []).map((e) => e.id),
    showTracked: Boolean(tracked),
  };

  detailCache.set(cacheKey(episodeId, userId), detail);
  return detail;
}
