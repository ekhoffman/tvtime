"use client";

import { createContext, useContext, useState } from "react";
import type {
  Episode,
  EpisodeWithWatchState,
  Season,
  ShowSummary,
  WatchListCard,
  WatchListSections,
} from "@/lib/data/types";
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

export type SectionKey = "watched" | "watchNext" | "watchLater" | "notStarted";

const LIVE_SECTIONS: SectionKey[] = ["watchNext", "watchLater", "notStarted"];

// <0 if `a` airs before `b`, >0 if after, 0 if equal. episodeNumber is only
// ever null for specials, which never reach the store (excluded upstream in
// getWatchListSections) - the ?? 0 here is just to satisfy the wider Episode
// type, not a real code path.
function compareEpisodeOrder(a: Episode, b: Episode): number {
  return a.seasonNumber - b.seasonNumber || (a.episodeNumber ?? 0) - (b.episodeNumber ?? 0);
}

// Marking an unwatched card watched isn't a simple relocation: it logs a history
// entry into `watched` AND either replaces the card in place (next queued episode)
// or removes it (queue exhausted) from its origin section.
function advanceEpisode(sections: WatchListSections, section: SectionKey, index: number): WatchListSections {
  const current = sections[section][index];
  // badge (LATEST/NEW) describes the episode/season that was just current, not
  // history - clear it so it doesn't linger on the archived Watched entry.
  const watchedEntry: WatchListCard = { ...current, watched: true, upcomingEpisodes: [], badge: null };

  const origin = sections[section];
  let nextOrigin: WatchListCard[];
  if (current.upcomingEpisodes.length > 0) {
    const [next, ...rest] = current.upcomingEpisodes;
    const replacement: WatchListCard = {
      show: current.show,
      episode: next,
      watched: false,
      watchCount: 1,
      upcomingEpisodes: rest,
      badge: null,
    };
    nextOrigin = origin.map((c, i) => (i === index ? replacement : c));
  } else {
    nextOrigin = origin.filter((_, i) => i !== index);
  }

  // Appended (not prepended): the newest watch sits at the bottom of Watched,
  // closest to Watch Next, rather than at the top.
  return { ...sections, [section]: nextOrigin, watched: [...sections.watched, watchedEntry] };
}

// The inverse of advanceEpisode: unwatching a history entry either rewinds an
// already-live card for that show (putting its current episode back at the
// front of the queue and surfacing the unwatched one), or - if no live card
// exists for that show right now - restores it directly as a new one.
//
// One wrinkle: the entry being unwatched isn't always the episode that was
// the card's current/frontier one when it was watched - markQueuedWatched lets
// an episode further ahead in the queue be watched out of order without
// disturbing the frontier. So this has to check which case it's undoing:
// if the entry airs *after* the live card's current episode, it was watched
// out of order and just needs to go back into the queue (sorted back into
// place); only if it airs *before* (i.e. it truly was the frontier) does the
// current episode get pushed back into the queue and replaced by the entry.
function unwatchEpisode(sections: WatchListSections, watchedIndex: number): WatchListSections {
  const entry = sections.watched[watchedIndex];
  const nextWatched = sections.watched.filter((_, i) => i !== watchedIndex);

  for (const key of LIVE_SECTIONS) {
    const idx = sections[key].findIndex((c) => c.show.id === entry.show.id);
    if (idx === -1) continue;
    const existing = sections[key][idx];

    if (compareEpisodeOrder(entry.episode, existing.episode) > 0) {
      // Watched out of order, ahead of the still-unwatched frontier - put it
      // back in the queue in chronological order; the current episode is
      // untouched since it was never the one that got watched.
      const requeued = [...existing.upcomingEpisodes, entry.episode].sort(compareEpisodeOrder);
      const updated: WatchListCard = { ...existing, upcomingEpisodes: requeued };
      const nextList = sections[key].map((c, i) => (i === idx ? updated : c));
      return { ...sections, watched: nextWatched, [key]: nextList };
    }

    const rewound: WatchListCard = {
      ...existing,
      episode: entry.episode,
      upcomingEpisodes: [existing.episode, ...existing.upcomingEpisodes],
      watched: false,
      watchCount: 1,
      badge: null,
    };
    const nextList = sections[key].map((c, i) => (i === idx ? rewound : c));
    return { ...sections, watched: nextWatched, [key]: nextList };
  }

  // No live card for this show anywhere - simplification: always restore into
  // Watch Next (Watch List vs. Watch Later placement is a recency-window rule
  // that depends on real watch history/dates, not available in local mock state).
  const restored: WatchListCard = {
    show: entry.show,
    episode: entry.episode,
    watched: false,
    watchCount: 1,
    upcomingEpisodes: [],
    badge: null,
  };
  return { ...sections, watched: nextWatched, watchNext: [restored, ...sections.watchNext] };
}

type QueuedLocation = { section: SectionKey; cardIndex: number; queueIndex: number };

// Watching an episode that's queued behind a card's current one (e.g. browsing
// ahead via swipe/arrow before watching what's actually current) doesn't
// replace the visible episode - it just logs that one episode as watched and
// shrinks the card's own queue/badge count by one.
function markQueuedEpisodeWatched(sections: WatchListSections, location: QueuedLocation): WatchListSections {
  const { section, cardIndex, queueIndex } = location;
  const card = sections[section][cardIndex];
  const queuedEpisode = card.upcomingEpisodes[queueIndex];
  const watchedEntry: WatchListCard = {
    show: card.show,
    episode: queuedEpisode,
    watched: true,
    watchCount: 1,
    upcomingEpisodes: [],
    badge: null,
  };
  const updatedCard: WatchListCard = {
    ...card,
    upcomingEpisodes: card.upcomingEpisodes.filter((_, i) => i !== queueIndex),
  };
  const nextOrigin = sections[section].map((c, i) => (i === cardIndex ? updatedCard : c));
  return { ...sections, [section]: nextOrigin, watched: [...sections.watched, watchedEntry] };
}

// Bulk season mark: archives the live card's current episode (if it's part of
// this season) plus every queued episode that's also part of this season, in
// order, stopping once the queue runs into an episode outside the season (or
// empties). One atomic pass, unlike calling markWatched/markQueuedWatched
// in a loop from a component - those read `sections` from a stale closure
// across repeated calls in the same tick and wouldn't compose correctly.
function markSeasonWatchedInSections(
  sections: WatchListSections,
  showId: number,
  episodeIds: Set<number>
): WatchListSections {
  for (const key of LIVE_SECTIONS) {
    const idx = sections[key].findIndex((c) => c.show.id === showId);
    if (idx === -1) continue;
    const card = sections[key][idx];
    if (!episodeIds.has(card.episode.id)) return sections; // current episode isn't in this season

    const watchedEntries: WatchListCard[] = [{ ...card, watched: true, upcomingEpisodes: [], badge: null }];
    let remainingQueue = card.upcomingEpisodes;
    while (remainingQueue.length > 0 && episodeIds.has(remainingQueue[0].id)) {
      const [next, ...rest] = remainingQueue;
      watchedEntries.push({ show: card.show, episode: next, watched: true, watchCount: 1, upcomingEpisodes: [], badge: null });
      remainingQueue = rest;
    }

    const nextList =
      remainingQueue.length > 0
        ? sections[key].map((c, i) =>
            i === idx
              ? {
                  show: card.show,
                  episode: remainingQueue[0],
                  watched: false,
                  watchCount: 1,
                  upcomingEpisodes: remainingQueue.slice(1),
                  badge: null,
                }
              : c
          )
        : sections[key].filter((_, i) => i !== idx);

    return { ...sections, [key]: nextList, watched: [...sections.watched, ...watchedEntries] };
  }
  return sections;
}

// Inverse: pulls every Watched entry for this show whose episode is part of
// this season back out, merging them into whichever live card exists for the
// show (sorted back into chronological order in its queue), or restoring a
// fresh card if none exists.
function unwatchSeasonInSections(
  sections: WatchListSections,
  showId: number,
  episodeIds: Set<number>
): WatchListSections {
  const toRestore = sections.watched.filter((c) => c.show.id === showId && episodeIds.has(c.episode.id));
  if (toRestore.length === 0) return sections;

  const nextWatched = sections.watched.filter((c) => !(c.show.id === showId && episodeIds.has(c.episode.id)));
  const episodesToRequeue = toRestore.map((c) => c.episode).sort(compareEpisodeOrder);

  for (const key of LIVE_SECTIONS) {
    const idx = sections[key].findIndex((c) => c.show.id === showId);
    if (idx === -1) continue;
    const existing = sections[key][idx];
    const merged = [...episodesToRequeue, ...existing.upcomingEpisodes].sort(compareEpisodeOrder);
    const updated: WatchListCard = { ...existing, upcomingEpisodes: merged };
    const nextList = sections[key].map((c, i) => (i === idx ? updated : c));
    return { ...sections, watched: nextWatched, [key]: nextList };
  }

  const [first, ...rest] = episodesToRequeue;
  const restored: WatchListCard = {
    show: toRestore[0].show,
    episode: first,
    watched: false,
    watchCount: 1,
    upcomingEpisodes: rest,
    badge: null,
  };
  return { ...sections, watched: nextWatched, watchNext: [restored, ...sections.watchNext] };
}

// Soft-delete: pulls a show's live card out of the active Watch List sections
// but leaves `watched` untouched, so its watch history survives for a
// potential re-add later (see addToNotStartedSection below).
function removeShowFromActiveSections(sections: WatchListSections, showId: number): WatchListSections {
  const next = { ...sections };
  for (const key of LIVE_SECTIONS) {
    next[key] = sections[key].filter((c) => c.show.id !== showId);
  }
  return next;
}

// The inverse of a soft-delete: restores a show as a fresh Not Started card at
// a given resume point (typically its first unwatched episode - callers
// resolve that against `sections.watched` first, so a re-add correctly skips
// whatever was already watched before removal instead of restarting at E01).
function addToNotStartedSection(
  sections: WatchListSections,
  show: ShowSummary,
  episode: Episode,
  upcomingEpisodes: Episode[]
): WatchListSections {
  const card: WatchListCard = { show, episode, watched: false, watchCount: 1, upcomingEpisodes, badge: null };
  return { ...sections, notStarted: [card, ...sections.notStarted] };
}

export type WatchListStoreValue = {
  sections: WatchListSections;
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
  /** Persists tracking a show with no resume point (everything already
   *  watched) - e.g. re-tracking a fully-watched show. Unlike
   *  addShowToNotStarted, there's nothing unwatched to surface as a live
   *  card, so this only writes the tracked_shows row. */
  trackShowOnly: (showId: number) => void;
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
  return { ...season, episodes, watchedCount };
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

// Single shared source of truth for Watch List state so the Watch List page
// and the Episode Sheet (mounted simultaneously - the sheet is a modal over
// the still-mounted Watch List) read and mutate the same data instead of each
// keeping its own disconnected local state.
export function WatchListStoreProvider({
  initial,
  children,
}: {
  initial: WatchListSections;
  children: React.ReactNode;
}) {
  const [sections, setSections] = useState(initial);
  const [loadingMoreWatched, setLoadingMoreWatched] = useState(false);
  const [localOverrides, setLocalOverrides] = useState<Map<number, { watched: boolean; watchCount: number }>>(
    new Map()
  );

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
    const allSections: SectionKey[] = [...LIVE_SECTIONS, "watched"];
    return allSections.some((key) => sections[key].some((c) => c.show.id === showId));
  }

  function markWatched(section: SectionKey, index: number): number | null {
    const current = sections[section][index];
    const nextEpisodeId = current.upcomingEpisodes.length > 0 ? current.upcomingEpisodes[0].id : null;
    setSections((prev) => advanceEpisode(prev, section, index));
    markEpisodeWatched(current.episode.id, current.show.id).catch((err) => console.error("Failed to persist watched episode", err));
    return nextEpisodeId;
  }

  function markQueuedWatched(location: QueuedLocation) {
    const card = sections[location.section][location.cardIndex];
    const episodeId = card.upcomingEpisodes[location.queueIndex].id;
    setSections((prev) => markQueuedEpisodeWatched(prev, location));
    markEpisodeWatched(episodeId, card.show.id).catch((err) => console.error("Failed to persist watched episode", err));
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
    incrementRewatchAction(watchedCard.episode.id, watchedCard.show.id).catch((err) => console.error("Failed to persist rewatch", err));
  }

  function markUnwatched(watchedIndex: number) {
    const episodeId = sections.watched[watchedIndex].episode.id;
    setSections((prev) => unwatchEpisode(prev, watchedIndex));
    unmarkEpisodeWatched(episodeId).catch((err) => console.error("Failed to persist unwatched episode", err));
  }

  function markSeasonWatched(showId: number, episodeIds: Set<number>) {
    setSections((prev) => markSeasonWatchedInSections(prev, showId, episodeIds));
    markSeasonWatchedAction(showId, Array.from(episodeIds)).catch((err) => console.error("Failed to persist season watched", err));
  }

  function unwatchSeason(showId: number, episodeIds: Set<number>) {
    setSections((prev) => unwatchSeasonInSections(prev, showId, episodeIds));
    unwatchSeasonAction(Array.from(episodeIds)).catch((err) => console.error("Failed to persist season unwatched", err));
  }

  function removeShowFromActive(showId: number) {
    setSections((prev) => removeShowFromActiveSections(prev, showId));
    untrackShow(showId).catch((err) => console.error("Failed to persist untrack", err));
  }

  function addShowToNotStarted(show: ShowSummary, episode: Episode, upcomingEpisodes: Episode[]) {
    setSections((prev) => addToNotStartedSection(prev, show, episode, upcomingEpisodes));
    trackShow(show.id).catch((err) => console.error("Failed to persist track", err));
  }

  function trackShowOnly(showId: number) {
    trackShow(showId).catch((err) => console.error("Failed to persist track", err));
  }

  function findLocalOverride(episodeId: number) {
    return localOverrides.get(episodeId) ?? null;
  }

  function markLocalWatched(episodeId: number, showId: number) {
    setLocalOverrides((prev) => new Map(prev).set(episodeId, { watched: true, watchCount: 1 }));
    markEpisodeWatched(episodeId, showId).catch((err) => console.error("Failed to persist watched episode", err));
  }

  function incrementLocalRewatch(episodeId: number, showId: number, baseWatchCount: number) {
    const current = localOverrides.get(episodeId)?.watchCount ?? baseWatchCount;
    setLocalOverrides((prev) => new Map(prev).set(episodeId, { watched: true, watchCount: current + 1 }));
    incrementRewatchAction(episodeId, showId).catch((err) => console.error("Failed to persist rewatch", err));
  }

  function markLocalUnwatched(episodeId: number) {
    setLocalOverrides((prev) => new Map(prev).set(episodeId, { watched: false, watchCount: 1 }));
    unmarkEpisodeWatched(episodeId).catch((err) => console.error("Failed to persist unwatched episode", err));
  }

  function loadMoreWatched() {
    if (loadingMoreWatched) return;
    setLoadingMoreWatched(true);
    getMoreWatchedEpisodes(sections.watched.length)
      .then(({ cards, hasMore }) => {
        setSections((prev) => ({ ...prev, watched: [...cards, ...prev.watched], hasMoreWatched: hasMore }));
      })
      .catch((err) => console.error("Failed to load more watched episodes", err))
      .finally(() => setLoadingMoreWatched(false));
  }

  const value: WatchListStoreValue = {
    sections,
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
    trackShowOnly,
    findLocalOverride,
    markLocalWatched,
    incrementLocalRewatch,
    markLocalUnwatched,
    loadMoreWatched,
    loadingMoreWatched,
  };

  return <WatchListStoreContext.Provider value={value}>{children}</WatchListStoreContext.Provider>;
}

export function useWatchListStore() {
  const ctx = useContext(WatchListStoreContext);
  if (!ctx) throw new Error("useWatchListStore must be used within a WatchListStoreProvider");
  return ctx;
}
