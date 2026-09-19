import { test, expect } from "@playwright/test";

test("Settings shows watch stat cards with real values for the seeded account", async ({ page }) => {
  await page.goto("/settings");
  // The seeded account has ~50% watched across three shows, so Episodes is
  // always a non-zero number once get_watch_stats resolves (placeholder is "–").
  const episodes = page.getByText("Episodes", { exact: true }).locator("xpath=preceding-sibling::span");
  await expect(episodes).toHaveText(/^[1-9][\d,]*$/);
  await expect(page.getByText("Time Watched", { exact: true }).locator("xpath=preceding-sibling::span")).toHaveText(/\d+[dhm]/);
  await expect(page.getByText("Shows Finished", { exact: true })).toBeVisible();
  await expect(page.getByText("Your Stats", { exact: true })).toBeVisible();
});
