import { createClient } from "@/lib/supabase/client";
import { ensureShowCached } from "@/lib/data/shows";
import { fetchWatchedPage } from "@/lib/data/watch-list";
import type { WatchListCard } from "@/lib/data/types";

// Every function here takes userId as a parameter rather than calling
// supabase.auth.getUser() itself - unlike getSession(), getUser() makes a
// real round trip to Supabase's auth server, and WatchListStoreProvider (the
// sole caller of all of these) already has the signed-in user's id from
// UserProvider's context, known once for the whole authenticated session.

export async function trackShow(showId: number, userId: string): Promise<void> {
  const supabase = createClient();
  const [, { data: existing }] = await Promise.all([
    ensureShowCached(showId),
    supabase.from("tracked_shows").select("removed_at").eq("user_id", userId).eq("show_id", showId).maybeSingle(),
  ]);

  // Already actively tracked - nothing to do. This guard matters beyond the
  // obvious redundant-write case: isShowTracked's client-side heuristic can
  // read a show as untracked when it's genuinely still tracked (fully
  // caught-up, watch history aged out of the loaded page - see
  // reconcileTrackedFromServer), which can route back here as a false
  // "start tracking" action. Without this check, re-running the upsert below
  // would silently reset added_at to now and reshuffle the show's Not
  // Started ordering for a show that was never actually untracked.
  if (existing && existing.removed_at === null) return;

  const { error } = await supabase
    .from("tracked_shows")
    .upsert({ user_id: userId, show_id: showId, added_at: new Date().toISOString(), removed_at: null }, { onConflict: "user_id,show_id" });
  if (error) throw new Error(`Failed to track show ${showId}: ${error.message}`);
}

export async function untrackShow(showId: number, userId: string): Promise<void> {
  const supabase = createClient();

  const { error } = await supabase
    .from("tracked_shows")
    .update({ removed_at: new Date().toISOString() })
    .eq("user_id", userId)
    .eq("show_id", showId);
  if (error) throw new Error(`Failed to untrack show ${showId}: ${error.message}`);
}

export async function markEpisodeWatched(episodeId: number, showId: number, userId: string): Promise<void> {
  const supabase = createClient();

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

export async function unmarkEpisodeWatched(episodeId: number, userId: string): Promise<void> {
  const supabase = createClient();

  const { error } = await supabase.from("watched_episodes").delete().eq("user_id", userId).eq("episode_id", episodeId);
  if (error) throw new Error(`Failed to unmark episode ${episodeId}: ${error.message}`);
}

export async function incrementRewatch(episodeId: number, showId: number, userId: string): Promise<void> {
  const supabase = createClient();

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

export async function markSeasonWatched(showId: number, episodeIds: number[], userId: string): Promise<void> {
  if (episodeIds.length === 0) return;
  const supabase = createClient();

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

export async function unwatchSeason(episodeIds: number[], userId: string): Promise<void> {
  if (episodeIds.length === 0) return;
  const supabase = createClient();

  const { error } = await supabase.from("watched_episodes").delete().eq("user_id", userId).in("episode_id", episodeIds);
  if (error) throw new Error(`Failed to unwatch season: ${error.message}`);
}

// Fetches the next-older page of watched episodes beyond what's already
// loaded in the Watch List's Watched section. `loadedCount` is how many are
// currently shown (sections.watched.length) - since that list is newest-last,
// this is exactly the number of most-recent watches to skip past to reach
// the next (older) page. Delegates to fetchWatchedPage - the exact same
// query getWatchListSections uses for the initial page, so the two "pages"
// of Watched can't drift out of sync with each other (see that function's
// comment for the bug this fixed).
export async function getMoreWatchedEpisodes(loadedCount: number, userId: string): Promise<{ cards: WatchListCard[]; hasMore: boolean }> {
  const supabase = createClient();
  return fetchWatchedPage(supabase, userId, loadedCount);
}
