"use server";

import { createClient } from "@/lib/supabase/server";
import { ensureShowCached } from "@/lib/data/shows";
import { toShowSummary, WATCHED_PAGE_SIZE } from "@/lib/data/watch-list";
import type { WatchListCard } from "@/lib/data/types";

async function requireUserId(): Promise<string> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Not signed in");
  return user.id;
}

export async function trackShow(showId: number): Promise<void> {
  const [userId] = await Promise.all([requireUserId(), ensureShowCached(showId)]);
  const supabase = await createClient();

  const { error } = await supabase
    .from("tracked_shows")
    .upsert({ user_id: userId, show_id: showId, added_at: new Date().toISOString(), removed_at: null }, { onConflict: "user_id,show_id" });
  if (error) throw new Error(`Failed to track show ${showId}: ${error.message}`);
}

export async function untrackShow(showId: number): Promise<void> {
  const userId = await requireUserId();
  const supabase = await createClient();

  const { error } = await supabase
    .from("tracked_shows")
    .update({ removed_at: new Date().toISOString() })
    .eq("user_id", userId)
    .eq("show_id", showId);
  if (error) throw new Error(`Failed to untrack show ${showId}: ${error.message}`);
}

export async function markEpisodeWatched(episodeId: number, showId: number): Promise<void> {
  const userId = await requireUserId();
  const supabase = await createClient();

  // ignoreDuplicates: marking an already-watched episode watched again is a
  // no-op, not a reset of its existing watch_count - that's incrementRewatch's job.
  const { error } = await supabase
    .from("watched_episodes")
    .upsert(
      { user_id: userId, episode_id: episodeId, show_id: showId, watched_at: new Date().toISOString(), watch_count: 1 },
      { onConflict: "user_id,episode_id", ignoreDuplicates: true },
    );
  if (error) throw new Error(`Failed to mark episode ${episodeId} watched: ${error.message}`);
}

export async function unmarkEpisodeWatched(episodeId: number): Promise<void> {
  const userId = await requireUserId();
  const supabase = await createClient();

  const { error } = await supabase.from("watched_episodes").delete().eq("user_id", userId).eq("episode_id", episodeId);
  if (error) throw new Error(`Failed to unmark episode ${episodeId}: ${error.message}`);
}

export async function incrementRewatch(episodeId: number, showId: number): Promise<void> {
  const userId = await requireUserId();
  const supabase = await createClient();

  const { data: existing } = await supabase
    .from("watched_episodes")
    .select("watch_count")
    .eq("user_id", userId)
    .eq("episode_id", episodeId)
    .maybeSingle();

  const { error } = await supabase
    .from("watched_episodes")
    .upsert(
      {
        user_id: userId,
        episode_id: episodeId,
        show_id: showId,
        watched_at: new Date().toISOString(),
        watch_count: (existing?.watch_count ?? 0) + 1,
      },
      { onConflict: "user_id,episode_id" },
    );
  if (error) throw new Error(`Failed to increment rewatch for episode ${episodeId}: ${error.message}`);
}

export async function markSeasonWatched(showId: number, episodeIds: number[]): Promise<void> {
  if (episodeIds.length === 0) return;
  const userId = await requireUserId();
  const supabase = await createClient();

  const { error } = await supabase.from("watched_episodes").upsert(
    episodeIds.map((episodeId) => ({
      user_id: userId,
      episode_id: episodeId,
      show_id: showId,
      watched_at: new Date().toISOString(),
      watch_count: 1,
    })),
    { onConflict: "user_id,episode_id", ignoreDuplicates: true },
  );
  if (error) throw new Error(`Failed to mark season watched: ${error.message}`);
}

export async function unwatchSeason(episodeIds: number[]): Promise<void> {
  if (episodeIds.length === 0) return;
  const userId = await requireUserId();
  const supabase = await createClient();

  const { error } = await supabase.from("watched_episodes").delete().eq("user_id", userId).in("episode_id", episodeIds);
  if (error) throw new Error(`Failed to unwatch season: ${error.message}`);
}

// Fetches the next-older page of watched episodes beyond what's already
// loaded in the Watch List's Watched section. `loadedCount` is how many are
// currently shown (sections.watched.length) - since that list is newest-last,
// this is exactly the number of most-recent watches to skip past to reach
// the next (older) page.
export async function getMoreWatchedEpisodes(loadedCount: number): Promise<{ cards: WatchListCard[]; hasMore: boolean }> {
  const userId = await requireUserId();
  const supabase = await createClient();

  // !inner (not a plain embed) so the type="regular" filter below can apply
  // to the joined episodes row - a watched special should never resurface
  // here, same as it never enters the Watch List in the first place.
  const { data, error } = await supabase
    .from("watched_episodes")
    .select(
      "watched_at, watch_count, episode:episodes!inner(id, show_id, season_id, season_number, episode_number, name, summary, airdate, image_url, type, show:shows(id, name, poster_url, network, premiered))",
    )
    .eq("user_id", userId)
    .eq("episode.type", "regular")
    .order("watched_at", { ascending: false })
    .range(loadedCount, loadedCount + WATCHED_PAGE_SIZE); // one extra, to detect hasMore
  if (error) throw new Error(`Failed to load more watched episodes: ${error.message}`);

  const rows = data ?? [];
  const hasMore = rows.length > WATCHED_PAGE_SIZE;
  const page = rows.slice(0, WATCHED_PAGE_SIZE);

  // Reversed to ascending (oldest-of-this-page first) to match the display
  // order this page gets prepended into - see getWatchListSections.
  const cards: WatchListCard[] = page
    .reverse()
    .map((row) => {
      const e = row.episode as unknown as {
        id: number;
        show_id: number;
        season_id: number;
        season_number: number;
        episode_number: number | null;
        name: string;
        summary: string | null;
        airdate: string | null;
        image_url: string | null;
        show: { id: number; name: string; poster_url: string | null; network: string | null; premiered: string | null };
      };
      return {
        show: toShowSummary(e.show),
        episode: {
          id: e.id,
          showId: e.show_id,
          seasonId: e.season_id,
          seasonNumber: e.season_number,
          episodeNumber: e.episode_number,
          name: e.name,
          summary: e.summary ?? "",
          airdate: e.airdate ?? "",
          imageUrl: e.image_url ?? undefined,
          isSpecial: false,
        },
        watched: true,
        watchCount: row.watch_count,
        upcomingEpisodes: [],
        badge: null,
      };
    });

  return { cards, hasMore };
}
