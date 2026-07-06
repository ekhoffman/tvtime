// Pure Watch List section-reconciliation functions, split out from
// WatchListStore.tsx so they're unit-testable in isolation - that file also
// pulls in "use server" actions (lib/data/watch-list-actions.ts, which
// transitively imports next/headers), which isn't something a plain test
// runner can load. Nothing here does I/O; every function is a pure
// sections-in, sections-out transform. WatchListStore.tsx imports these back
// in and re-exports SectionKey, so no consumer's import path changes.
import type { Episode, ShowSummary, WatchListCard, WatchListSections } from "@/lib/data/types";

export type SectionKey = "watched" | "watchNext" | "watchLater" | "notStarted";

export const LIVE_SECTIONS: SectionKey[] = ["watchNext", "watchLater", "notStarted"];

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

// Marking an unwatched card watched isn't a simple relocation: it logs a history
// entry into `watched` AND either replaces the card in place (next queued episode)
// or removes it (queue exhausted) from its origin section.
export function advanceEpisode(sections: WatchListSections, section: SectionKey, index: number): WatchListSections {
  const current = sections[section][index];
  // badge (LATEST/NEW) describes the episode/season that was just current, not
  // history - clear it so it doesn't linger on the archived Watched entry.
  const watchedEntry: WatchListCard = { ...current, watched: true, upcomingEpisodes: [], badge: null };
  const [next, ...rest] = current.upcomingEpisodes;
  const replacement: WatchListCard | null = next
    ? { show: current.show, episode: next, watched: false, watchCount: 1, upcomingEpisodes: rest, badge: null }
    : null;

  // Appended (not prepended): the newest watch sits at the bottom of Watched,
  // closest to Watch Next, rather than at the top.
  const withWatched = { ...sections, watched: [...sections.watched, watchedEntry] };

  if (section === "notStarted") return relocateFromNotStarted(withWatched, index, replacement);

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
export function unwatchEpisode(sections: WatchListSections, watchedIndex: number): WatchListSections {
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
  };
  const updatedCard: WatchListCard = {
    ...card,
    upcomingEpisodes: card.upcomingEpisodes.filter((_, i) => i !== queueIndex),
  };
  const withWatched = { ...sections, watched: [...sections.watched, watchedEntry] };

  if (section === "notStarted") return relocateFromNotStarted(withWatched, cardIndex, updatedCard);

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

    const watchedEntries: WatchListCard[] = [{ ...card, watched: true, upcomingEpisodes: [], badge: null }];
    let remainingQueue = card.upcomingEpisodes;
    while (remainingQueue.length > 0 && episodeIds.has(remainingQueue[0].id)) {
      const [next, ...rest] = remainingQueue;
      watchedEntries.push({ show: card.show, episode: next, watched: true, watchCount: 1, upcomingEpisodes: [], badge: null });
      remainingQueue = rest;
    }

    const replacement: WatchListCard | null =
      remainingQueue.length > 0
        ? { show: card.show, episode: remainingQueue[0], watched: false, watchCount: 1, upcomingEpisodes: remainingQueue.slice(1), badge: null }
        : null;
    const withWatched = { ...sections, watched: [...sections.watched, ...watchedEntries] };

    if (key === "notStarted") return relocateFromNotStarted(withWatched, idx, replacement);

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
  const card: WatchListCard = { show, episode, watched: false, watchCount: 1, upcomingEpisodes, badge: null };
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
