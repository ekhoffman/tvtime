import { createClient } from "@/lib/supabase/client";
import { ensureShowCached } from "@/lib/data/shows";
import { fetchWatchedPage } from "@/lib/data/watch-list";
import type { WatchedPage } from "@/lib/data/types";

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

// A row's watched_at predates an active rewatch's boundary - it's a leftover
// from before this cycle started, not evidence the episode's already been
// watched again this time around.
function isStaleForRewatch(watchedAt: string, rewatchStartedAt: string | null): boolean {
  return rewatchStartedAt !== null && watchedAt < rewatchStartedAt;
}

// Sets the rewatch epoch boundary for a show to now - every place that reads
// watched_episodes for this show treats a row as watched only if its
// watched_at is on or after this boundary (see getLiveTrioSections/getSeasons/
// getShowDetail). The rows themselves are never touched here, so the Watched
// section's history stays intact across a rewatch.
export async function startShowRewatch(showId: number, userId: string): Promise<void> {
  const supabase = createClient();

  const { error } = await supabase
    .from("tracked_shows")
    .update({ rewatch_started_at: new Date().toISOString() })
    .eq("user_id", userId)
    .eq("show_id", showId);
  if (error) throw new Error(`Failed to start rewatch for show ${showId}: ${error.message}`);
}

export async function markEpisodeWatched(
  episodeId: number,
  showId: number,
  userId: string,
  rewatchStartedAt: string | null = null,
): Promise<void> {
  const supabase = createClient();

  if (rewatchStartedAt !== null) {
    const { data: existing } = await supabase
      .from("watched_episodes")
      .select("watched_at, watch_count")
      .eq("user_id", userId)
      .eq("episode_id", episodeId)
      .maybeSingle();
    // The existing row predates this rewatch's start - marking it watched
    // again is a real re-advance (like incrementRewatch), not a no-op.
    if (existing && isStaleForRewatch(existing.watched_at, rewatchStartedAt)) {
      const { error } = await supabase.from("watched_episodes").upsert(
        {
          user_id: userId,
          episode_id: episodeId,
          show_id: showId,
          watched_at: new Date().toISOString(),
          watch_count: existing.watch_count + 1,
        },
        { onConflict: "user_id,episode_id" },
      );
      if (error) throw new Error(`Failed to mark episode ${episodeId} watched: ${error.message}`);
      return;
    }
  }

  // ignoreDuplicates: marking an already-watched episode watched again is a
  // no-op, not a reset of its existing watch_count - that's incrementRewatch's
  // job. Only reached when there's no active rewatch, or the existing row
  // already clears the rewatch boundary.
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

export async function markSeasonWatched(
  showId: number,
  episodeIds: number[],
  userId: string,
  rewatchStartedAt: string | null = null,
): Promise<void> {
  if (episodeIds.length === 0) return;
  const supabase = createClient();

  // Split into episodes whose existing row (if any) predates the rewatch
  // boundary - those need a real re-advance, bumping watch_count - versus
  // everything else, which keeps the plain ignoreDuplicates no-op-if-already-
  // watched behavior. Mirrors markEpisodeWatched's per-episode branch, just
  // batched since a season can be dozens of episodes.
  const staleCounts = new Map<number, number>();
  if (rewatchStartedAt !== null) {
    const { data: existingRows } = await supabase
      .from("watched_episodes")
      .select("episode_id, watched_at, watch_count")
      .eq("user_id", userId)
      .in("episode_id", episodeIds);
    for (const row of existingRows ?? []) {
      if (isStaleForRewatch(row.watched_at, rewatchStartedAt)) staleCounts.set(row.episode_id, row.watch_count);
    }
  }

  const now = new Date().toISOString();
  const freshIds = episodeIds.filter((id) => !staleCounts.has(id));

  if (freshIds.length > 0) {
    const { error } = await supabase.from("watched_episodes").upsert(
      freshIds.map((episodeId) => ({ user_id: userId, episode_id: episodeId, show_id: showId, watched_at: now, watch_count: 1 })),
      { onConflict: "user_id,episode_id", ignoreDuplicates: true },
    );
    if (error) throw new Error(`Failed to mark season watched: ${error.message}`);
  }

  if (staleCounts.size > 0) {
    const { error } = await supabase.from("watched_episodes").upsert(
      [...staleCounts.entries()].map(([episodeId, watchCount]) => ({
        user_id: userId,
        episode_id: episodeId,
        show_id: showId,
        watched_at: now,
        watch_count: watchCount + 1,
      })),
      { onConflict: "user_id,episode_id" },
    );
    if (error) throw new Error(`Failed to mark season watched: ${error.message}`);
  }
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
// query AppProviders uses for the initial page, so the two "pages" of
// Watched can't drift out of sync with each other (see that function's
// comment for the bug this fixed).
export async function getMoreWatchedEpisodes(loadedCount: number, userId: string): Promise<WatchedPage> {
  const supabase = createClient();
  return fetchWatchedPage(supabase, userId, loadedCount);
}
