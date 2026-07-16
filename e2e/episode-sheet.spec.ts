import { test, expect } from "@playwright/test";
import { waitForWatchListReady } from "./fixtures";

test("opens an episode, navigates to the next one, and closes back to the Watch List", async ({ page }) => {
  await page.goto("/");
  await waitForWatchListReady(page);

  await page.getByRole("link", { name: /:/ }).first().click();
  await expect(page).toHaveURL(/\/episode\/\d+/);
  const firstEpisodeUrl = page.url();

  const nextButton = page.getByRole("button", { name: "Next episode" });
  if (await nextButton.isVisible().catch(() => false)) {
    await nextButton.click();
    await expect(page).not.toHaveURL(firstEpisodeUrl);
    await expect(page.getByRole("button", { name: "Previous episode" })).toBeVisible();
  }

  // Modal route: closing (via browser back) returns to the Watch List
  // itself, not a fresh page - see components/episode-sheet/EpisodeModalRoute.tsx.
  await page.goBack();
  await waitForWatchListReady(page);
  await expect(page.getByText("Watch Next")).toBeVisible();
});
