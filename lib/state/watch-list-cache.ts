// An on-device copy of the last Watch List the user saw, so reopening the
// app can show real cards immediately instead of a skeleton while the live
// trio's fetch (getLiveTrioSections - every episode of every tracked show)
// runs. The fresh fetch still always happens; it replaces this copy once it
// lands, the same way a background refresh replaces stale data (see
// WatchListStore's handling of `fromCache` loads).
//
// Serialization/validation is kept pure (no localStorage access) so it's
// unit-testable without a DOM, same rationale as watch-list-refresh.ts.

import type { WatchListCard, WatchListSections } from "@/lib/data/types";
import { WATCHED_PAGE_SIZE } from "@/lib/data/watch-list";

export const WATCH_LIST_CACHE_KEY_PREFIX = "tvtime:watch-list-cache:";

// Bump whenever WatchListCard/Episode's shape changes in a way an old saved
// copy would no longer satisfy - an old copy is then simply ignored.
export const WATCH_LIST_CACHE_VERSION = 1;

// Past this age a saved copy is more likely to mislead (shows long since
// caught up, new seasons missing) than help - fall back to the skeleton.
export const WATCH_LIST_CACHE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

// How many queued episodes each card keeps in the saved copy. A show nobody
// has started can queue its whole run (hundreds of episodes), and the
// largest real account tracks ~700 shows - saving every queue in full could
// outgrow localStorage's ~5 MB budget. The fresh fetch restores full queues
// a few seconds later; this only needs to cover marking a few episodes in a
// row before then.
export const MAX_CACHED_UPCOMING_EPISODES = 10;

export type CachedWatchList = {
  sections: WatchListSections;
  rewatchStartedAtByShow: Map<number, string>;
  savedAt: number;
};

type StoredWatchList = {
  version: number;
  userId: string;
  savedAt: number;
  sections: WatchListSections;
  rewatchStartedAtByShow: [number, string][];
};

export function watchListCacheKey(userId: string): string {
  return WATCH_LIST_CACHE_KEY_PREFIX + userId;
}

function trimCard(card: WatchListCard): WatchListCard {
  if (card.upcomingEpisodes.length <= MAX_CACHED_UPCOMING_EPISODES) return card;
  return { ...card, upcomingEpisodes: card.upcomingEpisodes.slice(0, MAX_CACHED_UPCOMING_EPISODES) };
}

export function serializeWatchList(
  userId: string,
  sections: WatchListSections,
  rewatchStartedAtByShow: Map<number, string>,
  now: number,
): string {
  // `watched` is oldest-first, so the most recent page is its tail. Keeping
  // only that page (what a fresh load starts with anyway) means "Show more"
  // pages loaded this session aren't saved, and hasMoreWatched has to say
  // so if anything was cut.
  const trimmedWatched = sections.watched.length > WATCHED_PAGE_SIZE;
  const stored: StoredWatchList = {
    version: WATCH_LIST_CACHE_VERSION,
    userId,
    savedAt: now,
    sections: {
      watched: sections.watched.slice(-WATCHED_PAGE_SIZE),
      hasMoreWatched: sections.hasMoreWatched || trimmedWatched,
      watchNext: sections.watchNext.map(trimCard),
      watchLater: sections.watchLater.map(trimCard),
      notStarted: sections.notStarted.map(trimCard),
    },
    rewatchStartedAtByShow: [...rewatchStartedAtByShow],
  };
  return JSON.stringify(stored);
}

function isCardArray(value: unknown): value is WatchListCard[] {
  return (
    Array.isArray(value) &&
    value.every(
      (c) =>
        typeof c === "object" &&
        c !== null &&
        typeof c.show?.id === "number" &&
        typeof c.episode?.id === "number" &&
        Array.isArray(c.upcomingEpisodes),
    )
  );
}

/** Returns null for anything that isn't a usable copy for this user right
 *  now - missing, corrupt, from an older app version, another account's, or
 *  too old. */
export function parseWatchList(raw: string | null, userId: string, now: number): CachedWatchList | null {
  if (!raw) return null;
  let stored: Partial<StoredWatchList>;
  try {
    stored = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof stored !== "object" || stored === null) return null;
  if (stored.version !== WATCH_LIST_CACHE_VERSION || stored.userId !== userId) return null;
  if (typeof stored.savedAt !== "number" || now - stored.savedAt > WATCH_LIST_CACHE_MAX_AGE_MS || stored.savedAt > now) {
    return null;
  }
  const s = stored.sections;
  if (
    !s ||
    !isCardArray(s.watched) ||
    !isCardArray(s.watchNext) ||
    !isCardArray(s.watchLater) ||
    !isCardArray(s.notStarted) ||
    typeof s.hasMoreWatched !== "boolean" ||
    !Array.isArray(stored.rewatchStartedAtByShow)
  ) {
    return null;
  }
  return {
    sections: s,
    rewatchStartedAtByShow: new Map(stored.rewatchStartedAtByShow),
    savedAt: stored.savedAt,
  };
}

// The localStorage wrappers below swallow every error - private browsing,
// storage disabled, or a full quota should only ever cost the instant first
// paint, never break the Watch List itself.

export function loadCachedWatchList(userId: string): CachedWatchList | null {
  try {
    return parseWatchList(localStorage.getItem(watchListCacheKey(userId)), userId, Date.now());
  } catch {
    return null;
  }
}

export function saveCachedWatchList(
  userId: string,
  sections: WatchListSections,
  rewatchStartedAtByShow: Map<number, string>,
): void {
  const key = watchListCacheKey(userId);
  try {
    localStorage.setItem(key, serializeWatchList(userId, sections, rewatchStartedAtByShow, Date.now()));
  } catch {
    // Most likely over quota - drop the outdated copy rather than leave it
    // to be shown on the next open.
    try {
      localStorage.removeItem(key);
    } catch {
      // Storage unavailable entirely - nothing to clean up.
    }
  }
}

/** Removes every account's saved copy - on sign-out, so a shared device
 *  never shows the previous user's list. */
export function clearCachedWatchLists(): void {
  try {
    const keys: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key?.startsWith(WATCH_LIST_CACHE_KEY_PREFIX)) keys.push(key);
    }
    for (const key of keys) localStorage.removeItem(key);
  } catch {
    // Storage unavailable - nothing was saved to clear.
  }
}
