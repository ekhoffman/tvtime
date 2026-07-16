"use client";

import { createContext, useContext, useEffect, useState } from "react";
import type { Episode, EpisodeWithWatchState, Season, ShowSummary, WatchedPage, WatchListSections } from "@/lib/data/types";
import { hasAired } from "@/lib/data/episode-utils";
import { useUser } from "@/lib/state/UserProvider";
import {
  getMoreWatchedEpisodes,
  incrementRewatch as incrementRewatchAction,
  markEpisodeWatched,
  markSeasonWatched as markSeasonWatchedAction,
  trackShow,
  unmarkEpisodeWatched,
  untrackShow,
  unwatchSeason as unwatchSeasonAction,
} from "@/lib/data/watch-list-actions";
import {
  addToNotStartedAndMarkWatchedSection,
  addToNotStartedSection,
  advanceEpisode,
  LIVE_SECTIONS,
  markQueuedEpisodeWatched,
  markSeasonWatchedInSections,
  removeShowFromActiveSections,
  unwatchEpisode,
  unwatchSeasonInSections,
  type QueuedLocation,
  type SectionKey,
} from "@/lib/state/watch-list-reducers";

export type { SectionKey } from "@/lib/state/watch-list-reducers";

export type WatchListStoreValue = {
  sections: WatchListSections;
  /** Whether the Watched section's initial page has arrived - see
   *  AppProviders, which fetches it independently of the live trio below so
   *  each can render as soon as it's ready instead of gating on both. */
  historyLoaded: boolean;
  /** Whether Watch Next/Watch Later/Not Started have arrived - these three
   *  share one query+classification pass (see getLiveTrioSections) and
   *  always resolve together, independently of historyLoaded. */
  liveTrioLoaded: boolean;
  /** Where an unwatched card for this episode currently lives, if any. */
  findLiveCard: (episodeId: number) => { section: SectionKey; index: number } | null;
  /** Index into `sections.watched` for this episode, if it's already watched. */
  findWatchedIndex: (episodeId: number) => number | null;
  /** Where this episode sits inside some card's upcoming queue (not the card's
   *  current visible episode), if anywhere. */
  findQueuedEpisode: (episodeId: number) => QueuedLocation | null;
  /** Whether this show appears anywhere in the Watch List (live or watched) -
   *  i.e. is tracked, regardless of whether any episode has been watched yet. */
  isShowTracked: (showId: number) => boolean;
  /** Marks the card watched; returns the id of the episode that becomes the
   *  new current one for that show (if the queue had more), or null. */
  markWatched: (section: SectionKey, index: number) => number | null;
  markQueuedWatched: (location: QueuedLocation) => void;
  incrementRewatch: (watchedIndex: number) => void;
  markUnwatched: (watchedIndex: number) => void;
  /** Bulk season actions - a no-op for episodes of this show/season the store
   *  doesn't know about (nothing to reconcile there). */
  markSeasonWatched: (showId: number, episodeIds: Set<number>) => void;
  unwatchSeason: (showId: number, episodeIds: Set<number>) => void;
  /** Soft-delete: removes the show's live card (watchNext/watchLater/notStarted)
   *  but preserves its `watched` history for a potential re-add. */
  removeShowFromActive: (showId: number) => void;
  /** Restores a show as a fresh Not Started card at the given resume point. */
  addShowToNotStarted: (show: ShowSummary, episode: Episode, upcomingEpisodes: Episode[]) => void;
  /** Same as addShowToNotStarted, but also immediately marks watchedEpisodeId
   *  watched, as one atomic state transition - see the "Start watching"
   *  branch of useMarkEpisodeWatched, which needs this to avoid a stale-closure
   *  race (a second store call right after addShowToNotStarted wouldn't see
   *  the card it just added, since setSections doesn't apply synchronously).
   *  Returns the id of the episode that becomes current next, if any. */
  addShowToNotStartedAndMarkWatched: (
    show: ShowSummary,
    episode: Episode,
    upcomingEpisodes: Episode[],
    watchedEpisodeId: number
  ) => number | null;
  /** Persists tracking a show with no resume point (everything already
   *  watched) - e.g. re-tracking a fully-watched show. Unlike
   *  addShowToNotStarted, there's nothing unwatched to surface as a live
   *  card, so this only writes the tracked_shows row. */
  trackShowOnly: (showId: number) => void;
  /** Reconciles isShowTracked's local bookkeeping with a fresh, authoritative
   *  per-show tracked status (e.g. getShowDetail's own tracked_shows lookup)
   *  without persisting anything - unlike trackShowOnly, this doesn't mean
   *  "track this show now", it means "the server already says this show is
   *  tracked, make sure the local heuristic agrees." Needed because
   *  isShowTracked only has sections membership to go on, which misses a
   *  tracked show that's fully caught up (no live card - see
   *  getWatchListSections) *and* whose watch history isn't part of the
   *  Watched section's paginated page currently loaded client-side. */
  reconcileTrackedFromServer: (showId: number, tracked: boolean) => void;
  /** Watched-state override for an episode outside the store's knowledge
   *  entirely (e.g. a special, or any episode of an untracked show) - see
   *  resolveEpisodeWatched/resolveEpisodeWatchCount. */
  findLocalOverride: (episodeId: number) => { watched: boolean; watchCount: number } | null;
  /** Persists + reflects a watched/rewatch/unwatch for an episode the store
   *  doesn't otherwise track, so every view resolving through
   *  resolveEpisodeWatched (Episode Sheet, Show Detail's Episodes tab, ...)
   *  reflects it immediately with no page refetch needed. */
  markLocalWatched: (episodeId: number, showId: number) => void;
  incrementLocalRewatch: (episodeId: number, showId: number, baseWatchCount: number) => void;
  markLocalUnwatched: (episodeId: number) => void;
  /** Fetches and prepends the next-older page of watched episodes (see
   *  `sections.hasMoreWatched`). No-op while already loading. */
  loadMoreWatched: () => void;
  loadingMoreWatched: boolean;
  /** Bumped by TabsChrome's "Watch List" title tap - WatchListView watches
   *  this to re-run its mount-time scroll-to-Watch-Next logic on demand.
   *  TabsChrome and WatchListView are rendered as siblings under
   *  TabsLayout (chrome + <Outlet/>), not nested, so this shared store is
   *  the simplest way for one to signal the other without introducing a
   *  separate context just for this. */
  returnHomeSignal: number;
  requestReturnHome: () => void;
};

// Some episodes (e.g. a show's current Watch List card, or one queued behind
// it) are also tracked by this store - the store is the source of truth for
// those specific episodes' watched status, since the Episode Sheet mutates it
// directly. Episodes outside the store's knowledge entirely (a special, or
// any episode of an untracked show) fall back to the local-override map (see
// markLocalWatched/incrementLocalRewatch/markLocalUnwatched) if one has been
// recorded this session, then to whatever static watched flag the caller
// already has for it.
export function resolveEpisodeWatched(episode: EpisodeWithWatchState, store: WatchListStoreValue): boolean {
  if (store.findWatchedIndex(episode.id) !== null) return true;
  const override = store.findLocalOverride(episode.id);
  if (override) return override.watched;
  if (store.findLiveCard(episode.id) !== null || store.findQueuedEpisode(episode.id) !== null) return false;
  return episode.watched;
}

export function resolveEpisodeWatchCount(episode: EpisodeWithWatchState, store: WatchListStoreValue): number {
  const watchedIndex = store.findWatchedIndex(episode.id);
  if (watchedIndex !== null) return store.sections.watched[watchedIndex].watchCount;
  const override = store.findLocalOverride(episode.id);
  if (override) return override.watchCount;
  return episode.watchCount;
}

export function resolveSeason(season: Season, store: WatchListStoreValue): Season {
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
  store: WatchListStoreValue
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

const WatchListStoreContext = createContext<WatchListStoreValue | null>(null);

const EMPTY_SECTIONS: WatchListSections = { watched: [], hasMoreWatched: false, watchNext: [], watchLater: [], notStarted: [] };

// Single shared source of truth for Watch List state so the Watch List page
// and the Episode Sheet (mounted simultaneously - the sheet is a modal over
// the still-mounted Watch List) read and mutate the same data instead of each
// keeping its own disconnected local state.
//
// historyData/liveTrioData arrive independently (AppProviders fires their
// underlying fetches in parallel, each feeding its own state) rather than as
// one combined `initial` sections object - the provider mounts immediately
// with EMPTY_SECTIONS and merges each piece in via its own effect the moment
// it resolves, so WatchListView can render real content per-piece as soon as
// it's ready instead of gating the whole page behind the slower of the two.
export function WatchListStoreProvider({
  historyData,
  liveTrioData,
  children,
}: {
  historyData: WatchedPage | null;
  liveTrioData: Pick<WatchListSections, "watchNext" | "watchLater" | "notStarted"> | null;
  children: React.ReactNode;
}) {
  const { id: userId } = useUser();
  const [sections, setSections] = useState<WatchListSections>(EMPTY_SECTIONS);
  const [historyLoaded, setHistoryLoaded] = useState(false);
  const [liveTrioLoaded, setLiveTrioLoaded] = useState(false);
  const [loadingMoreWatched, setLoadingMoreWatched] = useState(false);

  // Two separate effects (not one) - each merges its own piece into
  // `sections` and flips its own loaded flag the instant that piece's prop
  // turns non-null, independent of whether the other piece has arrived yet.
  // Intentional immediate setState, same as ShowLayout's identical pattern:
  // this is syncing external async data (AppProviders' two independent
  // fetches) into store-owned state the moment it arrives, not a value
  // that could instead be derived during render - every subsequent mutation
  // (markWatched, etc.) further edits this same `sections` state directly.
  useEffect(() => {
    if (historyData === null) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSections((prev) => ({ ...prev, watched: historyData.cards, hasMoreWatched: historyData.hasMore }));
    setHistoryLoaded(true);
  }, [historyData]);

  useEffect(() => {
    if (liveTrioData === null) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSections((prev) => ({ ...prev, ...liveTrioData }));
    setLiveTrioLoaded(true);
  }, [liveTrioData]);

  const [returnHomeSignal, setReturnHomeSignal] = useState(0);
  const [localOverrides, setLocalOverrides] = useState<Map<number, { watched: boolean; watchCount: number }>>(
    new Map()
  );
  // Tracks shows that trackShowOnly persisted but that have no live/watched
  // card to represent them by (a show retracked from scratch with nothing
  // unwatched left) - isShowTracked needs this too, or a fresh tracked_shows
  // row with no other footprint in `sections` would be invisible until reload.
  const [extraTrackedShowIds, setExtraTrackedShowIds] = useState<Set<number>>(new Set());
  // The inverse problem: removeShowFromActive only clears a show's live
  // cards, deliberately leaving its `watched` entries in place (soft-delete -
  // see removeShowFromActiveSections). That means isShowTracked can't just
  // check `watched` membership as proof of current tracking, or a show with
  // any watch history would read as tracked forever after being removed,
  // until a reload re-fetches sections with it correctly excluded. This
  // wins over any stale `watched` entry until the next
  // re-track (trackShow/addShowToNotStarted/trackShowOnly all clear it).
  const [explicitlyUntrackedShowIds, setExplicitlyUntrackedShowIds] = useState<Set<number>>(new Set());

  function findLiveCard(episodeId: number): { section: SectionKey; index: number } | null {
    for (const key of LIVE_SECTIONS) {
      const index = sections[key].findIndex((c) => c.episode.id === episodeId);
      if (index !== -1) return { section: key, index };
    }
    return null;
  }

  function findWatchedIndex(episodeId: number): number | null {
    const index = sections.watched.findIndex((c) => c.episode.id === episodeId);
    return index === -1 ? null : index;
  }

  function findQueuedEpisode(episodeId: number): QueuedLocation | null {
    for (const key of LIVE_SECTIONS) {
      for (let cardIndex = 0; cardIndex < sections[key].length; cardIndex++) {
        const queueIndex = sections[key][cardIndex].upcomingEpisodes.findIndex((e) => e.id === episodeId);
        if (queueIndex !== -1) return { section: key, cardIndex, queueIndex };
      }
    }
    return null;
  }

  function isShowTracked(showId: number): boolean {
    if (explicitlyUntrackedShowIds.has(showId)) return false;
    const allSections: SectionKey[] = [...LIVE_SECTIONS, "watched"];
    return allSections.some((key) => sections[key].some((c) => c.show.id === showId)) || extraTrackedShowIds.has(showId);
  }

  function clearExplicitlyUntracked(showId: number) {
    setExplicitlyUntrackedShowIds((prev) => {
      if (!prev.has(showId)) return prev;
      const next = new Set(prev);
      next.delete(showId);
      return next;
    });
  }

  function markWatched(section: SectionKey, index: number): number | null {
    const current = sections[section][index];
    const nextEpisodeId = current.upcomingEpisodes.length > 0 ? current.upcomingEpisodes[0].id : null;
    setSections((prev) => advanceEpisode(prev, section, index));
    markEpisodeWatched(current.episode.id, current.show.id, userId).catch((err) => console.error("Failed to persist watched episode", err));
    return nextEpisodeId;
  }

  function markQueuedWatched(location: QueuedLocation) {
    const card = sections[location.section][location.cardIndex];
    const episodeId = card.upcomingEpisodes[location.queueIndex].id;
    setSections((prev) => markQueuedEpisodeWatched(prev, location));
    markEpisodeWatched(episodeId, card.show.id, userId).catch((err) => console.error("Failed to persist watched episode", err));
  }

  function incrementRewatch(watchedIndex: number) {
    const watchedCard = sections.watched[watchedIndex];
    setSections((prev) => {
      const card = prev.watched[watchedIndex];
      const updated = { ...card, watchCount: card.watchCount + 1 };
      const list = [...prev.watched];
      list[watchedIndex] = updated;
      return { ...prev, watched: list };
    });
    incrementRewatchAction(watchedCard.episode.id, watchedCard.show.id, userId).catch((err) => console.error("Failed to persist rewatch", err));
  }

  function markUnwatched(watchedIndex: number) {
    const episodeId = sections.watched[watchedIndex].episode.id;
    setSections((prev) => unwatchEpisode(prev, watchedIndex));
    unmarkEpisodeWatched(episodeId, userId).catch((err) => console.error("Failed to persist unwatched episode", err));
  }

  function markSeasonWatched(showId: number, episodeIds: Set<number>) {
    setSections((prev) => markSeasonWatchedInSections(prev, showId, episodeIds));
    markSeasonWatchedAction(showId, Array.from(episodeIds), userId).catch((err) => console.error("Failed to persist season watched", err));
  }

  function unwatchSeason(showId: number, episodeIds: Set<number>) {
    setSections((prev) => unwatchSeasonInSections(prev, showId, episodeIds));
    unwatchSeasonAction(Array.from(episodeIds), userId).catch((err) => console.error("Failed to persist season unwatched", err));
  }

  function removeShowFromActive(showId: number) {
    setSections((prev) => removeShowFromActiveSections(prev, showId));
    setExtraTrackedShowIds((prev) => {
      if (!prev.has(showId)) return prev;
      const next = new Set(prev);
      next.delete(showId);
      return next;
    });
    setExplicitlyUntrackedShowIds((prev) => new Set(prev).add(showId));
    untrackShow(showId, userId).catch((err) => console.error("Failed to persist untrack", err));
  }

  function addShowToNotStarted(show: ShowSummary, episode: Episode, upcomingEpisodes: Episode[]) {
    setSections((prev) => addToNotStartedSection(prev, show, episode, upcomingEpisodes));
    clearExplicitlyUntracked(show.id);
    trackShow(show.id, userId).catch((err) => console.error("Failed to persist track", err));
  }

  function addShowToNotStartedAndMarkWatched(
    show: ShowSummary,
    episode: Episode,
    upcomingEpisodes: Episode[],
    watchedEpisodeId: number
  ): number | null {
    const nextEpisodeId =
      watchedEpisodeId === episode.id && upcomingEpisodes.length > 0 ? upcomingEpisodes[0].id : null;
    setSections((prev) => addToNotStartedAndMarkWatchedSection(prev, show, episode, upcomingEpisodes, watchedEpisodeId));
    clearExplicitlyUntracked(show.id);
    trackShow(show.id, userId).catch((err) => console.error("Failed to persist track", err));
    markEpisodeWatched(watchedEpisodeId, show.id, userId).catch((err) => console.error("Failed to persist watched episode", err));
    return nextEpisodeId;
  }

  function trackShowOnly(showId: number) {
    setExtraTrackedShowIds((prev) => new Set(prev).add(showId));
    clearExplicitlyUntracked(showId);
    trackShow(showId, userId).catch((err) => console.error("Failed to persist track", err));
  }

  function reconcileTrackedFromServer(showId: number, tracked: boolean) {
    if (!tracked) return; // isShowTracked's default (untracked) already agrees
    setExtraTrackedShowIds((prev) => (prev.has(showId) ? prev : new Set(prev).add(showId)));
    clearExplicitlyUntracked(showId);
  }

  function findLocalOverride(episodeId: number) {
    return localOverrides.get(episodeId) ?? null;
  }

  function markLocalWatched(episodeId: number, showId: number) {
    setLocalOverrides((prev) => new Map(prev).set(episodeId, { watched: true, watchCount: 1 }));
    markEpisodeWatched(episodeId, showId, userId).catch((err) => console.error("Failed to persist watched episode", err));
  }

  function incrementLocalRewatch(episodeId: number, showId: number, baseWatchCount: number) {
    const current = localOverrides.get(episodeId)?.watchCount ?? baseWatchCount;
    setLocalOverrides((prev) => new Map(prev).set(episodeId, { watched: true, watchCount: current + 1 }));
    incrementRewatchAction(episodeId, showId, userId).catch((err) => console.error("Failed to persist rewatch", err));
  }

  function markLocalUnwatched(episodeId: number) {
    setLocalOverrides((prev) => new Map(prev).set(episodeId, { watched: false, watchCount: 1 }));
    unmarkEpisodeWatched(episodeId, userId).catch((err) => console.error("Failed to persist unwatched episode", err));
  }

  function loadMoreWatched() {
    if (loadingMoreWatched) return;
    setLoadingMoreWatched(true);
    getMoreWatchedEpisodes(sections.watched.length, userId)
      .then(({ cards, hasMore }) => {
        setSections((prev) => ({ ...prev, watched: [...cards, ...prev.watched], hasMoreWatched: hasMore }));
      })
      .catch((err) => console.error("Failed to load more watched episodes", err))
      .finally(() => setLoadingMoreWatched(false));
  }

  function requestReturnHome() {
    setReturnHomeSignal((n) => n + 1);
  }

  const value: WatchListStoreValue = {
    sections,
    historyLoaded,
    liveTrioLoaded,
    findLiveCard,
    findWatchedIndex,
    findQueuedEpisode,
    isShowTracked,
    markWatched,
    markQueuedWatched,
    incrementRewatch,
    markUnwatched,
    markSeasonWatched,
    unwatchSeason,
    removeShowFromActive,
    addShowToNotStarted,
    addShowToNotStartedAndMarkWatched,
    trackShowOnly,
    reconcileTrackedFromServer,
    findLocalOverride,
    markLocalWatched,
    incrementLocalRewatch,
    markLocalUnwatched,
    loadMoreWatched,
    loadingMoreWatched,
    returnHomeSignal,
    requestReturnHome,
  };

  return <WatchListStoreContext.Provider value={value}>{children}</WatchListStoreContext.Provider>;
}

export function useWatchListStore() {
  const ctx = useContext(WatchListStoreContext);
  if (!ctx) throw new Error("useWatchListStore must be used within a WatchListStoreProvider");
  return ctx;
}
