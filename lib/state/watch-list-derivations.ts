// Pure Watch List derivation functions, split out from WatchListStore.tsx so
// they're unit-testable without a React context or the store's persistence
// machinery (persist/pendingWrites/etc. all stay behind, in the store
// module) - same rationale as watch-list-reducers.ts's own split. Nothing
// here does I/O or touches React; every function is a plain
// data-plus-lookups-in, value-out transform. WatchListStore.tsx imports
// these back in and re-exports them, so no consumer's import path changes.
import type { Episode, EpisodeWithWatchState, Season } from "@/lib/data/types";
import { hasAired } from "@/lib/data/episode-utils";

// The narrow slice of WatchListStoreValue these functions actually need -
// defined here (not imported from WatchListStore.tsx) so this module has no
// dependency on the store/context file itself, and a test can satisfy it
// with a small hand-built object instead of the store's full ~20-member
// interface. WatchListStoreValue is a structural superset of this, so
// passing a real store value at every existing call site still typechecks
// with no changes needed there.
export type EpisodeWatchSource = {
  findWatchedIndex: (episodeId: number) => number | null;
  findLocalOverride: (episodeId: number) => { watched: boolean; watchCount: number } | null;
  findLiveCard: (episodeId: number) => unknown;
  findQueuedEpisode: (episodeId: number) => unknown;
  /** The active rewatch boundary for a show, if any - see resolveEpisodeWatched. */
  findRewatchStartedAt: (showId: number) => string | null;
  sections: { watched: { watchCount: number; watchedAt?: string }[] };
};

// A sections.watched entry is permanent history (untouched by a rewatch, by
// design - see the "Migration: show-level rewatch epoch" schema comment), so
// its mere presence there isn't enough to prove an episode counts as watched
// for the show's *current* cycle once a rewatch is active. Without this
// check, resolveEpisodeWatched below would keep reporting an episode as
// watched right after starting a rewatch on it, purely because its old watch
// is still sitting in the (deliberately unfiltered) Watched section - most
// visible immediately after starting a rewatch on a just-finished show, when
// the very episodes that need to read as freshly unwatched are exactly the
// ones most likely still loaded in that section.
function isStaleForRewatch(watchedAt: string | undefined, rewatchStartedAt: string | null): boolean {
  return rewatchStartedAt !== null && (!watchedAt || watchedAt < rewatchStartedAt);
}

// Some episodes (e.g. a show's current Watch List card, or one queued behind
// it) are also tracked by the store - the store is the source of truth for
// those specific episodes' watched status, since the Episode Sheet mutates it
// directly. Episodes outside the store's knowledge entirely (a special, or
// any episode of an untracked show) fall back to the local-override map (see
// markLocalWatched/incrementLocalRewatch/markLocalUnwatched) if one has been
// recorded this session, then to whatever static watched flag the caller
// already has for it.
export function resolveEpisodeWatched(episode: EpisodeWithWatchState, store: EpisodeWatchSource): boolean {
  const watchedIndex = store.findWatchedIndex(episode.id);
  if (watchedIndex !== null) {
    const rewatchStartedAt = store.findRewatchStartedAt(episode.showId);
    if (!isStaleForRewatch(store.sections.watched[watchedIndex].watchedAt, rewatchStartedAt)) return true;
  }
  const override = store.findLocalOverride(episode.id);
  if (override) return override.watched;
  if (store.findLiveCard(episode.id) !== null || store.findQueuedEpisode(episode.id) !== null) return false;
  return episode.watched;
}

export function resolveEpisodeWatchCount(episode: EpisodeWithWatchState, store: EpisodeWatchSource): number {
  const watchedIndex = store.findWatchedIndex(episode.id);
  if (watchedIndex !== null) {
    const rewatchStartedAt = store.findRewatchStartedAt(episode.showId);
    if (!isStaleForRewatch(store.sections.watched[watchedIndex].watchedAt, rewatchStartedAt)) {
      return store.sections.watched[watchedIndex].watchCount;
    }
  }
  const override = store.findLocalOverride(episode.id);
  if (override) return override.watchCount;
  return episode.watchCount;
}

export function resolveSeason(season: Season, store: EpisodeWatchSource): Season {
  if (season.episodes.length === 0) return season;
  const episodes = season.episodes.map((e) => ({
    ...e,
    watched: resolveEpisodeWatched(e, store),
    watchCount: resolveEpisodeWatchCount(e, store),
  }));
  const watchedCount = episodes.filter((e) => e.watched).length;
  // Recomputed live (not just trusted from the server-provided season prop)
  // so confirming an unaired episode watched via the Unaired Episode modal
  // immediately grows the progress bar's denominator too, instead of it
  // briefly reading over 100% until the next full reload. episodeCount
  // itself is untouched here on purpose - completion checks (season
  // checkmark fill/tap, isShowFullyWatched) still need the raw total so an
  // actively-airing season/show isn't treated as "done" just for being
  // caught up on what's aired so far.
  const progressTotal = episodes.filter((e) => hasAired(e.airdate) || e.watched).length;
  return { ...season, episodes, watchedCount, progressTotal };
}

// Seasons with real per-episode data resolve against the shared store (so
// this always agrees with the Episodes tab); seasons with none (e.g. older,
// already fully-watched seasons with no live Watch List card) just trust
// their own declared counts, same as resolveSeason does per-season.
export function isShowFullyWatched(seasons: Season[], store: EpisodeWatchSource): boolean {
  // seasons.length guard: Array.prototype.every() vacuously returns true on
  // an empty array, so a brand-new/episode-less show (no seasons yet at all)
  // would otherwise trivially read as fully watched - the same trap as the
  // per-season 0/0 case below, just one level up.
  if (seasons.length === 0) return false;
  return seasons.every((season) => {
    const resolved = resolveSeason(season, store);
    // episodeCount > 0 guard: see SeasonRow's identical guard - without it a
    // 0/0 season (no episode data yet) trivially satisfies every() for the
    // whole show, same trap as the per-season check this mirrors.
    return resolved.episodeCount > 0 && resolved.watchedCount >= resolved.episodeCount;
  });
}

// Where a show should resume when (re-)added to the Watch List: the first
// unwatched episode across all seasons with real per-episode data, in air
// order. Resolving against the store first (not just each season's own
// static flags) means resuming after a prior removal correctly skips
// whatever was already watched, instead of always restarting at S01E01 -
// the whole point of "watch history preserved for potential re-add." Used by
// both Show Detail's re-track toggle and tracking a show for the first time
// from Search (where every episode's static flag is false, so this simply
// resolves to episode 1 with no special-casing needed). Returns null if
// everything known is already watched (nothing to surface as Not Started).
export function findResumePoint(
  seasons: Season[],
  store: EpisodeWatchSource
): { episode: Episode; upcoming: Episode[] } | null {
  const episodes = seasons
    .map((season) => resolveSeason(season, store))
    .flatMap((season) => season.episodes)
    // Specials are excluded from the Watch List entirely - never eligible as
    // a resume point (the first unwatched episode to surface when tracking).
    .filter((e) => !e.isSpecial)
    .sort((a, b) => a.seasonNumber - b.seasonNumber || (a.episodeNumber ?? 0) - (b.episodeNumber ?? 0));
  const index = episodes.findIndex((e) => !e.watched);
  if (index === -1) return null;
  return { episode: episodes[index], upcoming: episodes.slice(index + 1) };
}
