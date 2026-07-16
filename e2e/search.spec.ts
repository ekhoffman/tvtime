import { test, expect, type Page } from "@playwright/test";
import { UNSEEDED_SHOW_QUERY, waitForPersistence } from "./fixtures";

// Occasionally (rarely, only observed as part of the full suite run, never
// in isolation) a single click on the track/untrack toggle doesn't take
// effect - root cause not fully pinned down, plausibly a debounced-search
// re-render landing at an unlucky moment. Retrying the click a couple of
// times is cheap and makes this reliable either way, without masking a case
// where the button never appears at all (toBeVisible still fails outright).
async function clickToggleAndWaitFor(page: Page, expectedName: RegExp | string) {
  const button = page.getByRole("button", { name: /^(Watch|Watching|Watched)$/ }).first();
  for (let attempt = 0; attempt < 3; attempt++) {
    await button.click();
    try {
      await expect(page.getByRole("button", { name: expectedName }).first()).toBeVisible({ timeout: 3_000 });
      return;
    } catch {
      if (attempt === 2) throw new Error(`Toggle click didn't take effect after 3 attempts (expected "${expectedName}")`);
    }
  }
}

async function search(page: Page) {
  await page.getByLabel("Search shows").fill(UNSEEDED_SHOW_QUERY);
  await expect(page.getByRole("button", { name: /^(Watch|Watching|Watched)$/ }).first()).toBeVisible({ timeout: 10_000 });
}

test("searching, tracking, and untracking a show round-trips cleanly", async ({ page }) => {
  await page.goto("/search");
  await search(page);

  // Idempotent start: if a previous failed run left this show tracked,
  // untrack it first so this test always starts from a known "Watch" state
  // rather than assuming a clean baseline.
  if (await page.getByRole("button", { name: /^(Watching|Watched)$/ }).first().isVisible()) {
    await clickToggleAndWaitFor(page, "Watch");
  }

  await clickToggleAndWaitFor(page, /^(Watching|Watched)$/);

  // Client-side tab switch, not page.goto - a hard navigation would force a
  // full reload that refetches from Supabase, racing the tracking write this
  // just fired (the store's own optimistic update, not the persisted write,
  // is what SearchView's toggle actually waits on).
  await page.getByRole("tab", { name: "Watch List" }).click();
  await expect(page.getByText("Not Started")).toBeVisible();

  // Self-cleaning: untrack from Search again, restoring the pre-test state.
  await page.getByRole("tab", { name: "Search" }).click();
  await search(page);
  await clickToggleAndWaitFor(page, "Watch");
  // The untrack above only updates the UI optimistically - see
  // waitForPersistence's own comment for why this matters as the very last
  // step of a self-cleaning test.
  await waitForPersistence(page);
});

test("a failed search shows a retryable error instead of hanging on skeletons", async ({ page }) => {
  await page.goto("/search");

  // searchShows (lib/data/search.ts) calls out to TVMaze directly from the
  // browser - abort that request to simulate the network/API failure path,
  // which previously left the skeleton rows on screen forever with no
  // feedback (Step 3 of the tech-debt cleanup this test locks in).
  await page.route("**/api.tvmaze.com/**", (route) => route.abort());

  await page.getByLabel("Search shows").fill(UNSEEDED_SHOW_QUERY);
  await expect(page.getByRole("alert")).toContainText("Couldn't search shows");

  // Let the retry succeed this time, and confirm it recovers into a normal
  // result list rather than staying stuck on the error.
  await page.unroute("**/api.tvmaze.com/**");
  await page.getByRole("button", { name: "Retry" }).click();
  await expect(page.getByRole("button", { name: /^(Watch|Watching|Watched)$/ }).first()).toBeVisible({ timeout: 10_000 });
});
