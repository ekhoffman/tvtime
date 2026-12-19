"use client";

import { createContext, useContext, useEffect, useRef, useState } from "react";
import type { Episode, ShowSummary, WatchedPage, WatchListSections } from "@/lib/data/types";
import { useUser } from "@/lib/state/UserProvider";
import { ErrorBanner } from "@/components/ui/ErrorBanner";
import {
  getMoreWatchedEpisodes,
  incrementRewatch as incrementRewatchAction,
  markEpisodeWatched,
  markSeasonWatched as markSeasonWatchedAction,
  startShowRewatch as startShowRewatchAction,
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
import { canApplyRefresh } from "@/lib/state/watch-list-refresh";
import { saveCachedWatchList } from "@/lib/state/watch-list-cache";

export type { SectionKey } from "@/lib/state/watch-list-reducers";

/** One fetch of the live trio, as AppProviders hands it over - the initial
 *  load or a later background refresh (see watch-list-refresh.ts). */
export type LiveTrioLoad = {
  sections: Pick<WatchListSections, "watchNext" | "watchLater" | "notStarted">;
  /** Per-show active rewatch boundaries - from the same fetchTrackedShowsInfo
   *  call, so they're applied (or dropped) together with `sections`. */
  rewatchStartedAtByShow: Map<number, string>;
  /** Date.now() when this fetch began - see canApplyRefresh. */
  fetchStartedAt: number;
  /** Read from the on-device copy (watch-list-cache.ts) rather than fetched -
   *  shown immediately on open, then replaced by the real fetch. */
  fromCache?: boolean;
};

/** The Watched section's first page, as AppProviders hands it over - see
 *  LiveTrioLoad, whose fetchStartedAt/fromCache this mirrors. */
export type HistoryLoad = {
  page: WatchedPage;
  fetchStartedAt: number;
  fromCache?: boolean;
};

export type RefetchKind = "history" | "liveTrio";
// Re-exported so no consumer's import path changes - see
// watch-list-derivations.ts for the pure implementations and why they moved.
export { findResumePoint, isShowFullyWatched, resolveEpisodeWatchCount, resolveEpisodeWatched, resolveSeason } from "@/lib/state/watch-list-derivations";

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
  /** The active rewatch epoch boundary for a show, if any - see
   *  resolveEpisodeWatched/resolveEpisodeWatchCount and the reducers'
   *  filterToActiveRewatchCycle. */
  findRewatchStartedAt: (showId: number) => string | null;
  /** Starts a fresh rewatch cycle for a fully-caught-up show: resets it to a
   *  Not Started card at episode 1 (everything else queued behind it) and
   *  sets its rewatch boundary to now, so subsequent watches/reads are scoped
   *  to this cycle while the show's prior watch history stays intact in the
   *  Watched section. Only meaningful for a show with no live card currently
   *  (i.e. isShowFullyWatched) - callers gate on that before calling this.
   *  allEpisodeIds evicts any stale pre-rewatch localOverrides entries for
   *  the show, so a stale override can't outrank the fresh post-boundary
   *  state (see resolveEpisodeWatched's override-before-server-flag order). */
  startShowRewatch: (show: ShowSummary, episode: Episode, upcomingEpisodes: Episode[], allEpisodeIds: Set<number>) => void;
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

const WatchListStoreContext = createContext<WatchListStoreValue | null>(null);

const EMPTY_SECTIONS: WatchListSections = { watched: [], hasMoreWatched: false, watchNext: [], watchLater: [], notStarted: [] };

type PersistFailure = {
  id: number;
  label: string;
  retry: () => void;
};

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
  requestRefetch,
  children,
}: {
  /** Null until the first page arrives (from the on-device copy or a fetch). */
  historyData: HistoryLoad | null;
  /** Null until the first load arrives; replaced by each later refresh. */
  liveTrioData: LiveTrioLoad | null;
  /** Asks AppProviders to fetch that piece again - used when a fresh fetch
   *  meant to replace on-device data had to be dropped (see
   *  scheduleRefetch). Must be a stable function. */
  requestRefetch: (kind: RefetchKind) => void;
  children: React.ReactNode;
}) {
  const { id: userId } = useUser();
  const [sections, setSections] = useState<WatchListSections>(EMPTY_SECTIONS);
  const [historyLoaded, setHistoryLoaded] = useState(false);
  const [liveTrioLoaded, setLiveTrioLoaded] = useState(false);
  const [loadingMoreWatched, setLoadingMoreWatched] = useState(false);

  // Write activity as of right now, read synchronously by the load effects
  // below - refs rather than state (pendingWrites is state, but only for
  // rendering its test marker) since those effects need the value at the
  // moment data arrives, not as of the last render.
  const writesInFlight = useRef(0);
  const lastWriteActivityAt = useRef(0);
  const liveTrioApplied = useRef(false);
  // Whether what's on screen for each piece is still the on-device copy
  // (see watch-list-cache.ts) rather than real fetched data.
  const historyFromCache = useRef(false);
  const liveTrioFromCache = useRef(false);
  const pendingRefetches = useRef(new Set<RefetchKind>());

  // Re-requests any fetch that was dropped while on-device data was showing,
  // once no write is in flight. Normally a dropped refresh just waits for the
  // next one (see canApplyRefresh), but here that would leave the saved copy
  // - possibly with trimmed episode queues - on screen for up to
  // WATCH_LIST_POLL_INTERVAL_MS. Called both when a fetch is dropped and
  // whenever a write settles.
  function flushRefetches() {
    if (writesInFlight.current > 0 || pendingRefetches.current.size === 0) return;
    const kinds = [...pendingRefetches.current];
    pendingRefetches.current.clear();
    // A short delay so the new fetch's fetchStartedAt lands strictly after
    // the last write's lastActivityAt - canApplyRefresh treats ties as unsafe.
    setTimeout(() => kinds.forEach((kind) => requestRefetch(kind)), 10);
  }

  function scheduleRefetch(kind: RefetchKind) {
    pendingRefetches.current.add(kind);
    flushRefetches();
  }

  // Applies on-device data unconditionally (it's only ever the first thing
  // shown). Fetched data replacing on-device data goes through the same
  // write-overlap check as a background refresh: a fetch that ran while the
  // user was tapping checkmarks on the saved copy may predate those writes,
  // and applying it would silently undo them on screen.
  function canReplaceCachedData(fetchStartedAt: number) {
    return canApplyRefresh(fetchStartedAt, { inFlight: writesInFlight.current, lastActivityAt: lastWriteActivityAt.current });
  }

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
    if (historyFromCache.current && !historyData.fromCache && !canReplaceCachedData(historyData.fetchStartedAt)) {
      scheduleRefetch("history");
      return;
    }
    historyFromCache.current = Boolean(historyData.fromCache);
    setSections((prev) => ({ ...prev, watched: historyData.page.cards, hasMoreWatched: historyData.page.hasMore }));
    setHistoryLoaded(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [historyData]);

  const [rewatchBoundaries, setRewatchBoundaries] = useState<Map<number, string>>(new Map());

  // The first load always applies. A later one (a background refresh, or the
  // real fetch replacing on-device data) is dropped if a write overlapped it
  // - see canApplyRefresh.
  useEffect(() => {
    if (liveTrioData === null) return;
    if (liveTrioApplied.current && !canReplaceCachedData(liveTrioData.fetchStartedAt)) {
      if (liveTrioFromCache.current) scheduleRefetch("liveTrio");
      return;
    }
    liveTrioApplied.current = true;
    liveTrioFromCache.current = Boolean(liveTrioData.fromCache);
    setSections((prev) => ({ ...prev, ...liveTrioData.sections }));
    setRewatchBoundaries(liveTrioData.rewatchStartedAtByShow);
    setLiveTrioLoaded(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [liveTrioData]);

  // Keeps the on-device copy current - including the user's own taps, so
  // the next open starts from what they last saw. Only once both pieces are
  // real fetched data, so the saved copy is never just re-saved over itself
  // (which would also keep pushing its savedAt forward). Debounced: for a
  // large account this serializes a sizable object, and a run of taps only
  // needs the last state saved.
  useEffect(() => {
    if (!historyLoaded || !liveTrioLoaded || historyFromCache.current || liveTrioFromCache.current) return;
    const timer = setTimeout(() => saveCachedWatchList(userId, sections, rewatchBoundaries), 500);
    return () => clearTimeout(timer);
  }, [userId, sections, rewatchBoundaries, historyLoaded, liveTrioLoaded]);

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

  // Failed writes surface here as retryable/dismissible ErrorBanners (see
  // render below) instead of only a console.error - previously every
  // mutating action below fired its persistence promise fire-and-forget with
  // nothing but a console.error on failure, so a dropped write (e.g. marking
  // an episode watched while offline) silently desynced the UI from Supabase
  // with no way for the user to even notice, let alone retry.
  const [persistFailures, setPersistFailures] = useState<PersistFailure[]>([]);
  const nextPersistId = useRef(0);
  // Exposed via a hidden DOM marker below (not just internal state) so
  // e2e/fixtures.ts's waitForPersistence can poll for "every write this test
  // fired has actually settled" instead of the current networkidle guess -
  // see that file's comment for the two real data-drift incidents this is
  // meant to close for good.
  const [pendingWrites, setPendingWrites] = useState(0);

  // Wraps a mutating call: tracks it as in-flight (pendingWrites), and on
  // failure adds a dismissible, retryable entry to persistFailures instead of
  // only logging. `id` is reused across retries of the same logical write
  // (rather than minted fresh each time) so a retry replaces its own banner
  // in place instead of stacking a second one alongside it while in flight.
  function persist(action: () => Promise<unknown>, label: string, id: number = nextPersistId.current++) {
    setPersistFailures((prev) => prev.filter((f) => f.id !== id));
    setPendingWrites((n) => n + 1);
    writesInFlight.current++;
    lastWriteActivityAt.current = Date.now();
    action()
      .catch((err) => {
        console.error(`Failed to persist ${label}`, err);
        setPersistFailures((prev) => [...prev, { id, label, retry: () => persist(action, label, id) }]);
      })
      .finally(() => {
        writesInFlight.current--;
        lastWriteActivityAt.current = Date.now();
        setPendingWrites((n) => n - 1);
        flushRefetches();
      });
  }

  function dismissPersistFailure(id: number) {
    setPersistFailures((prev) => prev.filter((f) => f.id !== id));
  }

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

  function findRewatchStartedAt(showId: number): string | null {
    return rewatchBoundaries.get(showId) ?? null;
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
    persist(() => markEpisodeWatched(current.episode.id, current.show.id, userId, findRewatchStartedAt(current.show.id)), "watched episode");
    return nextEpisodeId;
  }

  function markQueuedWatched(location: QueuedLocation) {
    const card = sections[location.section][location.cardIndex];
    const episodeId = card.upcomingEpisodes[location.queueIndex].id;
    setSections((prev) => markQueuedEpisodeWatched(prev, location));
    persist(() => markEpisodeWatched(episodeId, card.show.id, userId, findRewatchStartedAt(card.show.id)), "watched episode");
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
    persist(() => incrementRewatchAction(watchedCard.episode.id, watchedCard.show.id, userId), "rewatch");
  }

  function markUnwatched(watchedIndex: number) {
    const entry = sections.watched[watchedIndex];
    const episodeId = entry.episode.id;
    const rewatchStartedAt = findRewatchStartedAt(entry.show.id);
    setSections((prev) => unwatchEpisode(prev, watchedIndex, rewatchStartedAt));
    persist(() => unmarkEpisodeWatched(episodeId, userId), "unwatched episode");
  }

  function markSeasonWatched(showId: number, episodeIds: Set<number>) {
    setSections((prev) => markSeasonWatchedInSections(prev, showId, episodeIds));
    persist(() => markSeasonWatchedAction(showId, Array.from(episodeIds), userId, findRewatchStartedAt(showId)), "season watched");
  }

  function unwatchSeason(showId: number, episodeIds: Set<number>) {
    const rewatchStartedAt = findRewatchStartedAt(showId);
    setSections((prev) => unwatchSeasonInSections(prev, showId, episodeIds, rewatchStartedAt));
    persist(() => unwatchSeasonAction(Array.from(episodeIds), userId), "season unwatched");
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
    persist(() => untrackShow(showId, userId), "untrack");
  }

  function addShowToNotStarted(show: ShowSummary, episode: Episode, upcomingEpisodes: Episode[]) {
    setSections((prev) => addToNotStartedSection(prev, show, episode, upcomingEpisodes));
    clearExplicitlyUntracked(show.id);
    persist(() => trackShow(show.id, userId), "track");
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
    persist(() => trackShow(show.id, userId), "track");
    persist(() => markEpisodeWatched(watchedEpisodeId, show.id, userId), "watched episode");
    return nextEpisodeId;
  }

  function trackShowOnly(showId: number) {
    setExtraTrackedShowIds((prev) => new Set(prev).add(showId));
    clearExplicitlyUntracked(showId);
    persist(() => trackShow(showId, userId), "track");
  }

  function startShowRewatch(show: ShowSummary, episode: Episode, upcomingEpisodes: Episode[], allEpisodeIds: Set<number>) {
    setSections((prev) => addToNotStartedSection(prev, show, episode, upcomingEpisodes));
    setRewatchBoundaries((prev) => new Map(prev).set(show.id, new Date().toISOString()));
    setLocalOverrides((prev) => {
      if (![...allEpisodeIds].some((id) => prev.has(id))) return prev;
      const next = new Map(prev);
      for (const id of allEpisodeIds) next.delete(id);
      return next;
    });
    persist(() => startShowRewatchAction(show.id, userId), "rewatch");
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
    persist(() => markEpisodeWatched(episodeId, showId, userId, findRewatchStartedAt(showId)), "watched episode");
  }

  function incrementLocalRewatch(episodeId: number, showId: number, baseWatchCount: number) {
    const current = localOverrides.get(episodeId)?.watchCount ?? baseWatchCount;
    setLocalOverrides((prev) => new Map(prev).set(episodeId, { watched: true, watchCount: current + 1 }));
    persist(() => incrementRewatchAction(episodeId, showId, userId), "rewatch");
  }

  function markLocalUnwatched(episodeId: number) {
    setLocalOverrides((prev) => new Map(prev).set(episodeId, { watched: false, watchCount: 1 }));
    persist(() => unmarkEpisodeWatched(episodeId, userId), "unwatched episode");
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
    findRewatchStartedAt,
    startShowRewatch,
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

  return (
    <WatchListStoreContext.Provider value={value}>
      {/* Polled by e2e/fixtures.ts's waitForPersistence instead of guessing
          via networkidle - see the pendingWrites comment above. Not visually
          rendered; just a queryable marker of "every write started so far has
          settled" (success or failure - persistFailures below is what
          actually gates on success). */}
      <div data-testid="pending-writes" data-count={pendingWrites} className="hidden" aria-hidden="true" />
      {persistFailures.length > 0 && (
        <div className="flex flex-col gap-2 px-5 pt-3.5">
          {persistFailures.map((f) => (
            <ErrorBanner
              key={f.id}
              message={`Couldn't save ${f.label}.`}
              onRetry={f.retry}
              onDismiss={() => dismissPersistFailure(f.id)}
            />
          ))}
        </div>
      )}
      {children}
    </WatchListStoreContext.Provider>
  );
}

export function useWatchListStore() {
  const ctx = useContext(WatchListStoreContext);
  if (!ctx) throw new Error("useWatchListStore must be used within a WatchListStoreProvider");
  return ctx;
}
