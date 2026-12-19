import { test, expect, type Page } from "@playwright/test";
import { SEEDED_SHOWS, waitForPersistence, waitForWatchListReady } from "../fixtures";

// Opening the app used to sit on a skeleton for up to ~5s on a large account
// while getLiveTrioSections downloaded every episode of every tracked show.
// The Watch List is now saved on-device (lib/state/watch-list-cache.ts) and
// shown immediately on the next open, with the real fetch replacing it once
// it lands.
//
// Every read (GET) is held back here to make "the fetch hasn't landed yet"
// last long enough to observe and act in. Writes (marking watched) go
// straight through.

const CACHE_KEY_PREFIX = "tvtime:watch-list-cache:";

async function waitForCacheSaved(page: Page) {
  await page.waitForFunction(
    (prefix) => Object.keys(localStorage).some((k) => k.startsWith(prefix)),
    CACHE_KEY_PREFIX,
  );
}

// Holds back the *response*, not the request: the query runs against the
// database right away and its (by then outdated) answer arrives late -
// exactly the race of a slow fetch that started before the user tapped
// something. Delaying the request instead would let the query run after the
// tap's write and return already-correct data, hiding the bug.
async function delayReads(page: Page, ms: number) {
  await page.route("**/rest/v1/**", async (route) => {
    if (route.request().method() !== "GET") return route.continue();
    try {
      const response = await route.fetch();
      await new Promise((r) => setTimeout(r, ms));
      await route.fulfill({ response });
    } catch {
      // The test (and its page) ended while this read was still being held
      // back - nothing left to deliver it to.
    }
  });
}

test.afterEach(async ({ page }) => {
  await page.unrouteAll({ behavior: "ignoreErrors" });
});

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await waitForWatchListReady(page);
  await waitForCacheSaved(page);
});

test("reopening the app shows the saved Watch List immediately, with no skeleton", async ({ page }) => {
  await delayReads(page, 5000);
  await page.reload();

  // Well inside the 5s every read is being held for - only the on-device
  // copy can be supplying this.
  const watchNextLabel = page.getByText("Watch Next", { exact: true });
  await expect(watchNextLabel).toBeInViewport({ timeout: 2000 });
  await expect(page.getByTestId("section-label-skeleton")).toHaveCount(0);
  await expect(page.locator(".animate-pulse.rounded-card")).toHaveCount(0);
});

test("marking an episode watched on the saved list survives the real data arriving", async ({ page }) => {
  const showLink = page.getByRole("link", { name: new RegExp(`^${SEEDED_SHOWS.thePitt}: `) });
  const liveCardFor = (href: string, pressed: boolean) =>
    page
      .locator("div.animate-card-in")
      .filter({ has: page.locator(`a[href="${href}"]`) })
      .filter({ has: page.getByRole("button", { pressed }) });

  // The Pitt's live card - its checkmark unpressed (Watched section cards
  // for the same show have a pressed one).
  const liveCard = page
    .locator("div.animate-card-in")
    .filter({ has: showLink })
    .filter({ has: page.getByRole("button", { pressed: false }) })
    .first();
  const href = (await liveCard.getByRole("link", { name: new RegExp(`^${SEEDED_SHOWS.thePitt}: `) }).getAttribute("href"))!;
  expect(href).toMatch(/^\/episode\/\d+$/);

  let episodeListFetches = 0;
  page.on("response", (res) => {
    if (res.request().method() === "GET" && res.url().includes("/rest/v1/episodes?") && res.url().includes("show_id=in.")) {
      episodeListFetches++;
    }
  });
  await delayReads(page, 3000);
  await page.reload();

  // Tap the checkmark while the saved copy is still what's on screen - the
  // real fetch already started before this write, so it can't reflect it.
  await liveCardFor(href, false).getByRole("button", { pressed: false }).click();
  await expect(liveCardFor(href, true)).toHaveCount(1);
  await waitForPersistence(page);

  // That first fetch must be dropped rather than applied (applying it would
  // put the episode back as unwatched), and a second one requested once the
  // write settled - and that one applied.
  await expect.poll(() => episodeListFetches, { timeout: 15_000 }).toBeGreaterThanOrEqual(2);
  await page.waitForLoadState("networkidle");
  await expect(liveCardFor(href, false)).toHaveCount(0);
  await expect(liveCardFor(href, true)).toHaveCount(1);

  // Self-cleaning: unmark it again (tapping a watched checkmark opens the
  // Rewatch sheet - see show-detail.spec.ts).
  await page.unrouteAll({ behavior: "ignoreErrors" });
  await liveCardFor(href, true).getByRole("button", { pressed: true }).click();
  await page.getByRole("button", { name: "Mark unwatched" }).click();
  await expect(liveCardFor(href, false)).toHaveCount(1);
  await waitForPersistence(page);
});
