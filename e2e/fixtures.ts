import type { Page } from "@playwright/test";

// Shows seeded on the test account (see AGENTS.md's "Test account" section) -
// real, cached TVMaze shows with synthetic ~50%-watched progress. Silo has
// the most seasons/episodes, so it's the one used for scroll-height-dependent
// tests (e.g. the header-collapse regression).
export const SEEDED_SHOWS = {
  hacks: "Hacks",
  thePitt: "The Pitt",
  silo: "Silo",
} as const;

// TVMaze show IDs for the same three shows - lets a test navigate straight
// to /show/:id instead of finding a Watch List card first, which only works
// if the show happens to currently be tracked. Tests that toggle tracking
// itself (e.g. show-detail.spec.ts's "toggling Watching" test) need this: if
// a previous run's cleanup step didn't complete, the show may already be
// untracked and would otherwise be unreachable via the Watch List at all.
export const SEEDED_SHOW_IDS = {
  hacks: 54914,
  thePitt: 75632,
  silo: 38052,
} as const;

// A show that should never be part of the seeded baseline - used by
// search.spec.ts to track/untrack without touching the three shows above.
// Chosen for a stable, unambiguous single search result.
export const UNSEEDED_SHOW_QUERY = "Severance";

/** Waits for the Watch List's mount-time scroll effect to settle. */
export async function waitForWatchListReady(page: Page) {
  await page.waitForURL("/");
  // WatchListView renders its skeleton with reduced opacity/visibility until
  // its mount effect fires (see components/watch-list/WatchListCardSkeleton.tsx
  // and WatchListView's `ready` state) - waiting on network idle isn't
  // reliable here since the initial fetch may already be long done by the
  // time this runs against a warm dev server.
  await page.waitForLoadState("networkidle");
}

// Every mutating store action (trackShow/untrackShow/markEpisodeWatched/etc,
// see WatchListStore.tsx) persists to Supabase as a fire-and-forget promise -
// the UI updates optimistically and doesn't wait on it, so a test whose last
// action is a mutating click can pass its own UI assertion and then have
// Playwright tear down the page before that in-flight request actually
// completes, silently leaving the real seeded baseline in a dirty state
// (observed directly this session - two separate self-cleaning tests
// "passed" while actually leaving Silo/Severance mistracked). Call this
// after the LAST mutating action in any self-cleaning test, before the test
// function returns.
//
// WatchListStore now tracks in-flight writes itself (see its `persist()`
// helper) and exposes the live count via a hidden `data-testid="pending-writes"`
// marker - waiting on that is a precise "every write this test fired has
// actually settled" check, rather than the networkidle guess this used to be
// (networkidle can pass while a write is still in flight if anything else on
// the page went quiet, and can also hang on unrelated background requests
// that have nothing to do with persistence). Kept as a real assertion (not
// just a delay) - if a write never settles, this times out loudly instead of
// silently moving on.
export async function waitForPersistence(page: Page) {
  await page
    .getByTestId("pending-writes")
    .waitFor({ state: "attached" });
  await page.waitForFunction(
    () => document.querySelector('[data-testid="pending-writes"]')?.getAttribute("data-count") === "0",
    undefined,
    { timeout: 10_000 },
  );
}
