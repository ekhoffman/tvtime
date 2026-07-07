import type { EpisodeDetail } from "@/lib/data/types";
import { createClient } from "@/lib/supabase/client";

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

  return {
    id: episode.id,
    showId: episode.show_id,
    seasonId: episode.season_id,
    seasonNumber: episode.season_number,
    episodeNumber: episode.episode_number,
    name: episode.name,
    summary: episode.summary ?? "",
    airdate: episode.airdate ?? "",
    imageUrl: episode.image_url ?? undefined,
    isSpecial: episode.type !== "regular",
    watched,
    watchCount,
    showName: (episode.shows as unknown as { name: string } | null)?.name ?? "",
    episodeIds: (showEpisodes ?? []).map((e) => e.id),
    showTracked: Boolean(tracked),
  };
}
