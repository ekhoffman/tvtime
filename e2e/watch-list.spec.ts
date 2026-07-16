import { test, expect } from "@playwright/test";
import { waitForWatchListReady } from "./fixtures";

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await waitForWatchListReady(page);
});

test("loads the Watch List with its main sections", async ({ page }) => {
  // The seeded account is ~50% watched across three shows, so Watch Next
  // (each show's next unwatched episode) is always non-empty.
  await expect(page.getByText("Watch Next")).toBeVisible();
});

test("opening a Watch Next card navigates to its Episode Sheet", async ({ page }) => {
  await page.getByText("Watch Next").scrollIntoViewIfNeeded();
  const firstCard = page.getByRole("link", { name: /:/ }).first();
  await firstCard.click();
  await expect(page).toHaveURL(/\/episode\/\d+/);
  // Rendered as a modal over the Watch List, not a full-page navigation -
  // closing it should return to the same list, not a fresh page load.
  await page.goBack();
  await waitForWatchListReady(page);
  await expect(page.getByText("Watch Next")).toBeVisible();
});

test("Show more reveals older Watched history", async ({ page }) => {
  const showMore = page.getByRole("button", { name: "Show more" }).first();
  const cardsBefore = await page.getByRole("link", { name: /:/ }).count();
  await showMore.click();
  await expect
    .poll(async () => page.getByRole("link", { name: /:/ }).count())
    .toBeGreaterThan(cardsBefore);
});
