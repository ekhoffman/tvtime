import { test, expect } from "@playwright/test";
import { SEEDED_SHOWS, waitForWatchListReady, waitForPersistence } from "../fixtures";

// The Watch List's live trio used to be fetched only once per app load, and
// an installed PWA usually resumes from the background rather than reloading
// - so an episode that aired overnight never appeared in Watch Next until
// the app was fully closed and reopened (reported by a user as "the new
// episode isn't there when I expect it"). AppProviders now re-fetches it when
// the app returns to the foreground with data older than
// WATCH_LIST_STALE_AFTER_MS (see lib/state/watch-list-refresh.ts).
//
// There's no way to make an episode air on demand against the real seeded
// account, so this uses the other thing a re-fetch should pick up: the next
// episode being marked watched from a second tab. Same code path either way -
// both change what getLiveTrioSections returns without this tab doing
// anything itself.
test("Watch List re-fetches when the app returns to the foreground with stale data", async ({ page, context }) => {
  await page.goto("/");
  await waitForWatchListReady(page);

  // The Pitt's live card (its checkmark unpressed - Watched section cards
  // for the same show have a pressed one).
  const pittLink = page.getByRole("link", { name: new RegExp(`^${SEEDED_SHOWS.thePitt}: `) });
  const liveCard = page
    .locator("div.animate-card-in")
    .filter({ has: pittLink })
    .filter({ has: page.getByRole("button", { pressed: false }) })
    .first();
  const href = await liveCard.getByRole("link", { name: new RegExp(`^${SEEDED_SHOWS.thePitt}: `) }).getAttribute("href");
  expect(href).toMatch(/^\/episode\/\d+$/);
  const episodeLinks = page.locator(`a[href="${href}"]`);
  await expect(episodeLinks).toHaveCount(1);

  const otherTab = await context.newPage();
  await otherTab.goto(href!);
  const checkmark = otherTab.getByRole("button", { name: /^Mark ".*" watched$/ });
  const label = await checkmark.getAttribute("aria-label");
  await checkmark.click();
  await waitForPersistence(otherTab);

  // Not re-fetched yet: the data is fresh and nothing's told this tab to.
  await expect(episodeLinks).toHaveCount(1);

  // Simulate backgrounding and reopening the app more than
  // WATCH_LIST_STALE_AFTER_MS later. document.visibilityState is read-only,
  // so it's overridden for the event; Date.now is shifted rather than
  // installing Playwright's clock, which would also take over the app's own
  // timers.
  await page.evaluate(() => {
    const realNow = Date.now.bind(Date);
    Date.now = () => realNow() + 6 * 60 * 1000;
    const setVisibility = (state: DocumentVisibilityState) =>
      Object.defineProperty(document, "visibilityState", { configurable: true, get: () => state });
    setVisibility("hidden");
    document.dispatchEvent(new Event("visibilitychange"));
    setVisibility("visible");
    document.dispatchEvent(new Event("visibilitychange"));
  });

  // The episode watched elsewhere is gone from this tab's live cards.
  await expect(episodeLinks).toHaveCount(0);

  // Self-cleaning: unmark it again from the other tab (tapping a watched
  // checkmark opens the Rewatch sheet - see show-detail.spec.ts).
  await otherTab.goto(href!);
  const watchedCheckmark = otherTab.getByRole("button", { name: label! });
  await expect(watchedCheckmark).toHaveAttribute("aria-pressed", "true");
  await watchedCheckmark.click();
  await otherTab.getByRole("button", { name: "Mark unwatched" }).click();
  await expect(watchedCheckmark).toHaveAttribute("aria-pressed", "false");
  await waitForPersistence(otherTab);
});
