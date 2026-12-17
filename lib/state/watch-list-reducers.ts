// Pure Watch List section-reconciliation functions, split out from
// WatchListStore.tsx so they're unit-testable in isolation - that file also
// pulls in "use server" actions (lib/data/watch-list-actions.ts, which
// transitively imports next/headers), which isn't something a plain test
// runner can load. Nothing here does I/O; every function is a pure
// sections-in, sections-out transform. WatchListStore.tsx imports these back
// in and re-exports SectionKey, so no consumer's import path changes.
import type { Episode, ShowSummary, WatchListCard, WatchListSections } from "@/lib/data/types";
import { withFinaleBadge } from "@/lib/data/finale";

export type SectionKey = "watched" | "watchNext" | "watchLater" | "notStarted";

export const LIVE_SECTIONS: SectionKey[] = ["watchNext", "watchLater", "notStarted"];

// Mirrors getWatchListSections' own recency-window default - the real
// per-user watched_section_days setting lives in user_settings and isn't
// loaded into the client store, so this is the best available approximation
// for deciding locally whether a card belongs in Watch Next or Watch Later.
// Only wrong for an account that's changed this setting away from the
// default; a full reload always recomputes it exactly either way.
const DEFAULT_WATCHED_SECTION_DAYS_MS = 60 * 24 * 60 * 60 * 1000;

// Mirrors getWatchListSections' isActive rule: a show belongs in Watch Next
// (rather than Watch Later) if its most recent watch is within the recency
// window, or its current episode itself aired within that window regardless
// of watch history (a revived show's new episode shouldn't get buried under
// stale watch history).
function computeIsActive(currentEpisodeAirdate: string, lastWatchedAt: number): boolean {
  const now = Date.now();
  const airedAt = currentEpisodeAirdate ? new Date(currentEpisodeAirdate).getTime() : 0;
  const recentlyAired = currentEpisodeAirdate !== "" && now - airedAt <= DEFAULT_WATCHED_SECTION_DAYS_MS;
  return now - lastWatchedAt <= DEFAULT_WATCHED_SECTION_DAYS_MS || recentlyAired;
}

// Most recent watchedAt among this show's remaining watched history, or
// -Infinity if none - cards loaded from a fresh section fetch always carry
// watchedAt (see fetchWatchedPage); cards archived locally this session do
// too (see advanceEpisode et al.), so this only misses entries from before
// that field existed, which age out of the Watched page's pagination anyway.
function latestWatchedAt(watched: WatchListCard[], showId: number): number {
  return watched
    .filter((c) => c.show.id === showId)
    .reduce((max, c) => Math.max(max, c.watchedAt ? new Date(c.watchedAt).getTime() : -Infinity), -Infinity);
}

// The Watched section is permanent history (untouched by a rewatch, by
// design), so a show's pre-rewatch watches are still sitting in `watched`
// after its rewatch starts. Anything computed from "this show's watch
// history" for feed-classification purposes (target section, NEW/PREMIERE
// badge) needs to only consider entries from the current cycle - mirrors the
// same boundary rule getLiveTrioSections/getSeasons apply server-side.
function filterToActiveRewatchCycle(watched: WatchListCard[], showId: number, rewatchStartedAt: string | null): WatchListCard[] {
  const showWatched = watched.filter((c) => c.show.id === showId);
  if (rewatchStartedAt === null) return showWatched;
  return showWatched.filter((c) => c.watchedAt !== undefined && c.watchedAt >= rewatchStartedAt);
}

// The shape of an unwatched "live" card - shared by every place that
// constructs one (advanceEpisode, markSeasonWatchedInSections,
// addToNotStartedSection, and the no-live-card restore branches of
// unwatchEpisode/unwatchSeasonInSections), which previously each hand-rolled
// the same object literal independently - easy to miss updating one when the
// shape changes (already happened once, when watchedAt was added).
function makeLiveCard(show: ShowSummary, episode: Episode, upcomingEpisodes: Episode[], badge: WatchListCard["badge"] = null): WatchListCard {
  return { show, episode, watched: false, watchCount: 1, upcomingEpisodes, badge };
}

// <0 if `a` airs before `b`, >0 if after, 0 if equal. episodeNumber is only
// ever null for specials, which never reach the store (excluded upstream in
// getWatchListSections) - the ?? 0 here is just to satisfy the wider Episode
// type, not a real code path.
export function compareEpisodeOrder(a: Episode, b: Episode): number {
  return a.seasonNumber - b.seasonNumber || (a.episodeNumber ?? 0) - (b.episodeNumber ?? 0);
}

// A "Not Started" card only exists while its show has zero watched episodes
// (see getWatchListSections) - the moment any episode of it gets watched
// (current, queued, or via a bulk season mark), the server reclassifies the
// show into Watch Next, since a just-watched episode always falls inside the
// recency window. Mirrors that here so the three notStarted-mutating
// functions below don't leave a card misfiled under Not Started until the
// next full reload.
export function relocateFromNotStarted(
  sections: WatchListSections,
  index: number,
  replacement: WatchListCard | null
): WatchListSections {
  const notStarted = sections.notStarted.filter((_, i) => i !== index);
  const watchNext = replacement ? [replacement, ...sections.watchNext] : sections.watchNext;
  return { ...sections, notStarted, watchNext };
}

// A fresh watch's watchedAt is "now", which unconditionally satisfies
// computeIsActive - so unlike unwatching (below), no recency math is needed
// here to know a card that was sitting in Watch Later just became active
// again, it just needs to move. Mirrors relocateFromNotStarted's shape.
export function relocateFromWatchLaterIfActivated(
  sections: WatchListSections,
  index: number,
  replacement: WatchListCard | null
): WatchListSections {
  const watchLater = sections.watchLater.filter((_, i) => i !== index);
  const watchNext = replacement ? [replacement, ...sections.watchNext] : sections.watchNext;
  return { ...sections, watchLater, watchNext };
}

// Marking an unwatched card watched isn't a simple relocation: it logs a history
// entry into `watched` AND either replaces the card in place (next queued episode)
// or removes it (queue exhausted) from its origin section.
export function advanceEpisode(sections: WatchListSections, section: SectionKey, index: number): WatchListSections {
  const current = sections[section][index];
  // badge (LATEST/NEW) describes the episode/season that was just current, not
  // history - clear it so it doesn't linger on the archived Watched entry.
  const watchedEntry: WatchListCard = { ...current, watched: true, upcomingEpisodes: [], badge: null, watchedAt: new Date().toISOString() };
  const [next, ...rest] = current.upcomingEpisodes;
  // A finale's badge travels with its Episode (see lib/data/finale.ts), so
  // advancing onto one shows FINALE straight away rather than only after
  // the next full reload.
  const replacement: WatchListCard | null = next ? makeLiveCard(current.show, next, rest, withFinaleBadge(next, null)) : null;

  // Appended (not prepended): the newest watch sits at the bottom of Watched,
  // closest to Watch Next, rather than at the top.
  const withWatched = { ...sections, watched: [...sections.watched, watchedEntry] };

  if (section === "notStarted") return relocateFromNotStarted(withWatched, index, replacement);
  if (section === "watchLater") return relocateFromWatchLaterIfActivated(withWatched, index, replacement);

  const origin = sections[section];
  const nextOrigin = replacement ? origin.map((c, i) => (i === index ? replacement : c)) : origin.filter((_, i) => i !== index);
  return { ...withWatched, [section]: nextOrigin };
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
// Recomputes the NEW/PREMIERE badge the same way getWatchListSections does
// (episode number 1 for a true season/series premiere, else season number
// ahead of anything ever watched for this show) - the entry being restored
// may well have been the premiere that earned it in the first place, and
// simply nulling it (as unwatchEpisode used to, unconditionally) left a
// since-unwatched premiere with no badge until the next full reload
// recomputed it. LATEST can't be recovered the same way - it also depends on
// the show's Running/Ended status, which isn't part of the client's cached
// ShowSummary - so that case still falls back to no badge until the next
// reload.
function recomputeNewBadge(
  nextWatched: WatchListCard[],
  showId: number,
  restoredSeasonNumber: number,
  restoredEpisodeNumber: number | null,
  rewatchStartedAt: string | null
): WatchListCard["badge"] {
  if (restoredEpisodeNumber === 1) return "PREMIERE";
  const maxWatchedSeasonNumber = filterToActiveRewatchCycle(nextWatched, showId, rewatchStartedAt).reduce(
    (max, c) => Math.max(max, c.episode.seasonNumber),
    -Infinity
  );
  return restoredSeasonNumber > maxWatchedSeasonNumber ? "NEW" : null;
}

// recomputeNewBadge, with a finale taking precedence (same rule as
// getLiveTrioSections) - FINALE/SERIES_FINALE, unlike LATEST, is fully
// recoverable client-side since it's carried on the Episode itself.
function recomputeBadge(
  nextWatched: WatchListCard[],
  showId: number,
  restored: Episode,
  rewatchStartedAt: string | null
): WatchListCard["badge"] {
  return withFinaleBadge(
    restored,
    recomputeNewBadge(nextWatched, showId, restored.seasonNumber, restored.episodeNumber, rewatchStartedAt)
  );
}

// A show with zero watched episodes left anywhere reclassifies as Not
// Started (mirrors getWatchListSections' own rule - a Not Started card only
// exists while a show has zero watch history at all), not Watch Next/Watch
// Later - e.g. removing every watched episode of a show that was only just
// tracked a moment ago via "Start watching". Otherwise, unwatching can go
// either way for an already-established show: removing a watch might drop
// its last activity outside the recency window, or might not, depending on
// whatever watch history is left.
function computeTargetSection(
  nextWatched: WatchListCard[],
  showId: number,
  currentEpisodeAirdate: string,
  rewatchStartedAt: string | null
): SectionKey {
  const relevant = filterToActiveRewatchCycle(nextWatched, showId, rewatchStartedAt);
  if (relevant.length === 0) return "notStarted";
  return computeIsActive(currentEpisodeAirdate, latestWatchedAt(relevant, showId)) ? "watchNext" : "watchLater";
}

// Places `updated` into `sections[key]` in place, then moves it to whichever
// section its recomputed target actually is - a no-op move (already
// correct) when they agree, which is the common case. Not Started cards
// never carry a badge (see getWatchListSections' own notStarted push), so
// the badge is cleared when that's the target regardless of what the caller
// computed it as (a card losing its last watched episode would otherwise
// often compute a spurious NEW badge - nothing left in watch history to
// compare its season number against).
function relocateBetweenActiveSections(
  sections: WatchListSections,
  nextWatched: WatchListCard[],
  key: SectionKey,
  idx: number,
  updated: WatchListCard,
  rewatchStartedAt: string | null
): WatchListSections {
  const withUpdated = { ...sections, watched: nextWatched, [key]: sections[key].map((c, i) => (i === idx ? updated : c)) };
  if (key !== "watchNext" && key !== "watchLater") return withUpdated;

  const targetKey = computeTargetSection(nextWatched, updated.show.id, updated.episode.airdate, rewatchStartedAt);
  const finalCard = targetKey === "notStarted" ? { ...updated, badge: null } : updated;
  if (targetKey === key) return withUpdated;

  const fromList = withUpdated[key].filter((_, i) => i !== idx);
  return { ...withUpdated, [key]: fromList, [targetKey]: [finalCard, ...withUpdated[targetKey]] };
}

export function unwatchEpisode(
  sections: WatchListSections,
  watchedIndex: number,
  rewatchStartedAt: string | null = null
): WatchListSections {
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
      return relocateBetweenActiveSections(sections, nextWatched, key, idx, updated, rewatchStartedAt);
    }

    const rewound: WatchListCard = {
      ...existing,
      episode: entry.episode,
      upcomingEpisodes: [existing.episode, ...existing.upcomingEpisodes],
      watched: false,
      watchCount: 1,
      badge: recomputeBadge(nextWatched, entry.show.id, entry.episode, rewatchStartedAt),
    };
    return relocateBetweenActiveSections(sections, nextWatched, key, idx, rewound, rewatchStartedAt);
  }

  // No live card for this show anywhere (it was fully caught up).
  const targetKey = computeTargetSection(nextWatched, entry.show.id, entry.episode.airdate, rewatchStartedAt);
  const badge = targetKey === "notStarted" ? null : recomputeBadge(nextWatched, entry.show.id, entry.episode, rewatchStartedAt);
  const restored = makeLiveCard(entry.show, entry.episode, [], badge);
  return { ...sections, watched: nextWatched, [targetKey]: [restored, ...sections[targetKey]] };
}

export type QueuedLocation = { section: SectionKey; cardIndex: number; queueIndex: number };

// Watching an episode that's queued behind a card's current one (e.g. browsing
// ahead via swipe/arrow before watching what's actually current) doesn't
// replace the visible episode - it just logs that one episode as watched and
// shrinks the card's own queue/badge count by one.
export function markQueuedEpisodeWatched(sections: WatchListSections, location: QueuedLocation): WatchListSections {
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
    watchedAt: new Date().toISOString(),
  };
  const updatedCard: WatchListCard = {
    ...card,
    upcomingEpisodes: card.upcomingEpisodes.filter((_, i) => i !== queueIndex),
  };
  const withWatched = { ...sections, watched: [...sections.watched, watchedEntry] };

  if (section === "notStarted") return relocateFromNotStarted(withWatched, cardIndex, updatedCard);
  if (section === "watchLater") return relocateFromWatchLaterIfActivated(withWatched, cardIndex, updatedCard);

  const nextOrigin = sections[section].map((c, i) => (i === cardIndex ? updatedCard : c));
  return { ...withWatched, [section]: nextOrigin };
}

// Bulk season mark: archives the live card's current episode (if it's part of
// this season) plus every queued episode that's also part of this season, in
// order, stopping once the queue runs into an episode outside the season (or
// empties). One atomic pass, unlike calling markWatched/markQueuedWatched
// in a loop from a component - those read `sections` from a stale closure
// across repeated calls in the same tick and wouldn't compose correctly.
export function markSeasonWatchedInSections(
  sections: WatchListSections,
  showId: number,
  episodeIds: Set<number>
): WatchListSections {
  for (const key of LIVE_SECTIONS) {
    const idx = sections[key].findIndex((c) => c.show.id === showId);
    if (idx === -1) continue;
    const card = sections[key][idx];
    if (!episodeIds.has(card.episode.id)) return sections; // current episode isn't in this season

    const watchedAt = new Date().toISOString();
    const watchedEntries: WatchListCard[] = [{ ...card, watched: true, upcomingEpisodes: [], badge: null, watchedAt }];
    let remainingQueue = card.upcomingEpisodes;
    while (remainingQueue.length > 0 && episodeIds.has(remainingQueue[0].id)) {
      const [next, ...rest] = remainingQueue;
      watchedEntries.push({ show: card.show, episode: next, watched: true, watchCount: 1, upcomingEpisodes: [], badge: null, watchedAt });
      remainingQueue = rest;
    }

    const replacement: WatchListCard | null =
      remainingQueue.length > 0
        ? makeLiveCard(card.show, remainingQueue[0], remainingQueue.slice(1), withFinaleBadge(remainingQueue[0], null))
        : null;
    const withWatched = { ...sections, watched: [...sections.watched, ...watchedEntries] };

    if (key === "notStarted") return relocateFromNotStarted(withWatched, idx, replacement);
    if (key === "watchLater") return relocateFromWatchLaterIfActivated(withWatched, idx, replacement);

    const nextList = replacement ? sections[key].map((c, i) => (i === idx ? replacement : c)) : sections[key].filter((_, i) => i !== idx);
    return { ...withWatched, [key]: nextList };
  }
  return sections;
}

// Inverse: pulls every Watched entry for this show whose episode is part of
// this season back out, merging them into whichever live card exists for the
// show (sorted back into chronological order in its queue), or restoring a
// fresh card if none exists.
export function unwatchSeasonInSections(
  sections: WatchListSections,
  showId: number,
  episodeIds: Set<number>,
  rewatchStartedAt: string | null = null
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
    return relocateBetweenActiveSections(sections, nextWatched, key, idx, updated, rewatchStartedAt);
  }

  const [first, ...rest] = episodesToRequeue;
  const targetKey = computeTargetSection(nextWatched, showId, first.airdate, rewatchStartedAt);
  const restored = makeLiveCard(toRestore[0].show, first, rest, targetKey === "notStarted" ? null : withFinaleBadge(first, null));
  return { ...sections, watched: nextWatched, [targetKey]: [restored, ...sections[targetKey]] };
}

// Soft-delete: pulls a show's live card out of the active Watch List sections
// but leaves `watched` untouched, so its watch history survives for a
// potential re-add later (see addToNotStartedSection below).
export function removeShowFromActiveSections(sections: WatchListSections, showId: number): WatchListSections {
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
export function addToNotStartedSection(
  sections: WatchListSections,
  show: ShowSummary,
  episode: Episode,
  upcomingEpisodes: Episode[]
): WatchListSections {
  const card = makeLiveCard(show, episode, upcomingEpisodes);
  return { ...sections, notStarted: [card, ...sections.notStarted] };
}

// Combines addToNotStartedSection with immediately marking one of that card's
// episodes watched, as a single sections transform. Needed because "Start
// Watching" confirms a still-unwatched episode in the same gesture that first
// tracks the show - a second setSections call right after this one can't see
// the card this just added (React schedules state updates rather than
// applying them synchronously), so the mark-watched step has to be composed
// into the same transform instead of looked up afterward. watchedEpisodeId
// is guaranteed by findResumePoint's contract to be either the resume episode
// itself or one of upcomingEpisodes (nothing unwatched ever sorts before it).
export function addToNotStartedAndMarkWatchedSection(
  sections: WatchListSections,
  show: ShowSummary,
  resumeEpisode: Episode,
  upcomingEpisodes: Episode[],
  watchedEpisodeId: number
): WatchListSections {
  const withCard = addToNotStartedSection(sections, show, resumeEpisode, upcomingEpisodes);
  const cardIndex = 0; // just prepended, above

  if (watchedEpisodeId === resumeEpisode.id) {
    return advanceEpisode(withCard, "notStarted", cardIndex);
  }

  const queueIndex = upcomingEpisodes.findIndex((e) => e.id === watchedEpisodeId);
  if (queueIndex === -1) return withCard;
  return markQueuedEpisodeWatched(withCard, { section: "notStarted", cardIndex, queueIndex });
}
