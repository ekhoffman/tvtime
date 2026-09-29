// Pure timing rules for re-fetching the Watch List's live trio (Watch Next/
// Watch Later/Not Started) after the initial load - split out so they're
// unit-testable without React, same rationale as watch-list-derivations.ts.
//
// Why re-fetch at all: getLiveTrioSections decides which episodes have aired
// at fetch time, and an installed PWA usually resumes from the background
// instead of reloading - so without this, an episode that aired overnight
// never showed up in Watch Next until the app happened to be fully reloaded.

// Coming back to the app re-fetches only if the current data is at least
// this old - quick app switches shouldn't each cost a full re-fetch.
export const WATCH_LIST_STALE_AFTER_MS = 5 * 60 * 1000;

// While the app stays open and visible, re-fetch this often so an episode
// airing mid-session still shows up.
export const WATCH_LIST_POLL_INTERVAL_MS = 15 * 60 * 1000;

export function isWatchListStale(loadedAt: number, now: number): boolean {
  return now - loadedAt >= WATCH_LIST_STALE_AFTER_MS;
}

// Every store mutation updates the UI optimistically and persists in the
// background (see WatchListStore's persist()). A re-fetch whose queries ran
// while any write was still in flight may or may not reflect that write, so
// applying it could silently revert a just-tapped checkmark. Safe to apply
// only if nothing was in flight and no write started or finished since the
// fetch began - otherwise drop it and let the next refresh pick things up.
// Ties count as unsafe.
export function canApplyRefresh(
  fetchStartedAt: number,
  writes: { inFlight: number; lastActivityAt: number },
): boolean {
  return writes.inFlight === 0 && writes.lastActivityAt < fetchStartedAt;
}
