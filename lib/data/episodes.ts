import type { EpisodeDetail } from "@/lib/data/types";
import { createClient } from "@/lib/supabase/client";

export async function getEpisodeDetail(episodeId: number): Promise<EpisodeDetail | null> {
  const supabase = createClient();

  // The episode row and the current user don't depend on each other, so
  // fetch them as one round trip instead of two sequential ones - this
  // function's original server-side version paid negligible latency per
  // round trip, but from the browser each one is a real network hop, and
  // this used to be 4 of them back to back.
  const [{ data: episode }, {
    data: { user },
  }] = await Promise.all([
    supabase.from("episodes").select("*, shows(name)").eq("id", episodeId).maybeSingle(),
    supabase.auth.getUser(),
  ]);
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
  // This and the watched-row lookup both only need `episode`/`user`, not
  // each other, so they also run as one round trip rather than two.
  const [{ data: showEpisodes }, { data: watchedRow }] = await Promise.all([
    episode.type === "regular"
      ? supabase
          .from("episodes")
          .select("id")
          .eq("show_id", episode.show_id)
          .eq("type", "regular")
          .order("season_number")
          .order("episode_number")
      : supabase.from("episodes").select("id").eq("show_id", episode.show_id).neq("type", "regular").order("airdate"),
    user
      ? supabase.from("watched_episodes").select("watch_count").eq("user_id", user.id).eq("episode_id", episodeId).maybeSingle()
      : Promise.resolve({ data: null }),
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
  };
}
