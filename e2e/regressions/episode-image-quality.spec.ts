import { test, expect } from "@playwright/test";
import { waitForWatchListReady } from "../fixtures";

// Regression coverage for issue #1 (Episode Sheet image quality degraded
// after a prior perf fix): TVMaze's cached "medium" image URLs are suffixed
// (medium_landscape/medium_portrait, not a bare "medium" segment), and their
// full-resolution counterpart is always original_untouched - see
// lib/tvmaze/image.ts's toOriginalTvMazeImage(). A regex/logic regression
// there would silently start serving the low-res cached URL again.
test("Episode Sheet renders the original_untouched image, never a medium one", async ({ page }) => {
  await page.goto("/");
  await waitForWatchListReady(page);
  await page.getByRole("link", { name: /:/ }).first().click();
  await expect(page).toHaveURL(/\/episode\/\d+/);

  // Scoped to the sheet's dialog, not just the page - EpisodeModalRoute
  // renders as an overlay on top of the Watch List (backgroundLocation), so
  // the underlying page's own ShowCard poster <img>s are still in the DOM
  // behind it and would otherwise be picked up instead.
  const img = page.getByRole("dialog").locator('img[alt]:not([alt=""])').first();
  await expect(img).toBeVisible();
  const src = await img.getAttribute("src");

  expect(src).toBeTruthy();
  expect(src).not.toContain("/uploads/images/medium");
  expect(src).toContain("/uploads/images/original_untouched/");
});
