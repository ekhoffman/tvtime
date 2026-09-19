import { test, expect, type Page } from "@playwright/test";
import { waitForWatchListReady } from "./fixtures";

// The running dev build's commit is pinned by playwright.config.ts's
// CF_PAGES_COMMIT_SHA; /version.json is mocked to be newer or identical.
const NOTE = { tag: "NEW", text: "A shiny e2e-only feature" };

async function mockDeployedBuild(page: Page, commit: string, version: string, extraReleases: string[] = []) {
  await page.route(/\/version\.json/, (route) =>
    route.fulfill({
      json: {
        version,
        commit,
        releases: [version, ...extraReleases].map((v) => ({ version: v, date: "2026-09-18", entries: [NOTE] })),
      },
    }),
  );
}

test("dot on the avatar and an Update pill appear for a newer build, and the dot clears once Settings is opened", async ({ page }) => {
  await mockDeployedBuild(page, "e2e-newer-build", "99.0.0");
  await page.goto("/");
  await waitForWatchListReady(page);
  await expect(page.getByTestId("update-dot")).toBeVisible();

  await page.getByRole("link", { name: /Settings/ }).click();
  await expect(page.getByText("What's new")).toBeVisible();
  await expect(page.getByText("99.0.0", { exact: true })).toBeVisible();
  await expect(page.getByText(NOTE.text)).toBeVisible();
  await expect(page.getByRole("button", { name: "Update" })).toBeVisible();
  await expect(page.getByText(/😕/)).toBeVisible();

  // Seen, not installed: the pill stays but the dot is gone.
  await page.getByRole("link", { name: "Back" }).click();
  await waitForWatchListReady(page);
  await expect(page.getByRole("link", { name: "Settings" })).toBeVisible();
  await expect(page.getByTestId("update-dot")).toHaveCount(0);
});

test("shows no dot and no Update pill when already on the latest build", async ({ page }) => {
  await mockDeployedBuild(page, "e2e-current-build", "1.0.0");
  await page.goto("/");
  await waitForWatchListReady(page);
  await expect(page.getByRole("link", { name: "Settings" })).toBeVisible();
  await expect(page.getByTestId("update-dot")).toHaveCount(0);

  await page.getByRole("link", { name: "Settings" }).click();
  await expect(page.getByText("What's new")).toBeVisible();
  await expect(page.getByText(/🎉/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Update" })).toHaveCount(0);
});
