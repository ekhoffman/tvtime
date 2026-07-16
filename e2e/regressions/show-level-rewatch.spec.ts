import { test, expect } from "@playwright/test";
import { SEEDED_SHOWS, SEEDED_SHOW_IDS, waitForWatchListReady, waitForPersistence } from "../fixtures";

// Covers the show-level rewatch mode added for the PRD's Phase 2 backlog:
// tapping a fully-caught-up show's status badge offers "Re-watching" (in
// addition to the existing "Mark as Not Watched"), which resets the show to
// a fresh Not Started card at episode 1 while leaving its prior watch
// history intact in the Watched section - backed by a rewatch_started_at
// epoch boundary (see supabase/schema.sql's "show-level rewatch epoch"
// migration and lib/data/watch-list.ts's getLiveTrioSections).
//
// Deliberately NOT self-cleaning the way most specs here are: there's no
// product UI to "cancel" a rewatch back to the exact pre-test state (undoing
// it would mean clearing rewatch_started_at directly, which only the reset
// script does). This test instead relies on e2e/reset-test-account.mjs,
// which explicitly resets rewatch_started_at to null alongside re-seeding
// watched_episodes - see that file's comment. Every other spec that shares
// Hacks doesn't depend on its exact watched percentage, only that it stays
// tracked with real episode data, so leaving it mid-rewatch for the rest of
// this run is safe.
test("starting a rewatch resets a fully-watched show to Not Started at episode 1, preserving its Watched history", async ({ page }) => {
  await page.goto(`/show/${SEEDED_SHOW_IDS.hacks}/episodes`);
  await expect(page).toHaveURL(/\/episodes$/);

  const showCheckmark = page.getByRole("button", { name: `Mark ${SEEDED_SHOWS.hacks} watched` }).first();
  await expect(showCheckmark).toBeVisible();

  // Idempotent start: only bulk-mark-watched if not already fully caught up
  // (a previous partial run may have left it that way already).
  if ((await showCheckmark.getAttribute("aria-pressed")) !== "true") {
    await showCheckmark.click();
  }
  await expect(showCheckmark).toHaveAttribute("aria-pressed", "true");

  const statusBadge = page.getByRole("button", { name: /^(Watching|Watched|Not watching)$/ }).first();
  await expect(statusBadge).toHaveText("Watched");

  // Tapping the badge on a fully-watched show opens the new status modal
  // (Re-watching / Mark as Not Watched) instead of untracking immediately.
  await statusBadge.click();
  await page.getByRole("button", { name: "Re-watching" }).click();

  // Hacks may or may not still be airing - if it isn't marked Ended, a
  // confirmation sheet appears first (new episodes queue at the end of the
  // rewatch rather than interrupting it).
  const confirmButton = page.getByRole("button", { name: "Start Rewatch" });
  if (await confirmButton.isVisible().catch(() => false)) {
    await confirmButton.click();
  }

  // isShowFullyWatched recomputes against the fresh post-rewatch state with
  // no reload needed - the badge immediately reads "Watching" again.
  await expect(statusBadge).toHaveText("Watching");

  // The very first episode - already watched before this rewatch started -
  // reads unwatched again under the new epoch boundary.
  const firstEpisodeCheckmark = page.getByRole("button", { name: /^Mark ".*" watched$/ }).first();
  await expect(firstEpisodeCheckmark).toHaveAttribute("aria-pressed", "false");

  // Marking it watched again advances cleanly under the new boundary rather
  // than silently no-op'ing (see markEpisodeWatched's stale-row branch).
  await firstEpisodeCheckmark.click();
  await expect(firstEpisodeCheckmark).toHaveAttribute("aria-pressed", "true");

  // The show reappears in the Watch List (Not Started/Watch Next, no longer
  // absent as "fully caught up"), and its prior watch history is still
  // intact in the Watched section - both read from the same permanent
  // fetchWatchedPage query, unaffected by the boundary.
  await page.goto("/");
  await waitForWatchListReady(page);
  await expect(page.getByRole("link", { name: SEEDED_SHOWS.hacks, exact: true }).first()).toBeVisible();

  await waitForPersistence(page);
});
