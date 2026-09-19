import { test, expect } from "@playwright/test";
import { waitForWatchListReady } from "./fixtures";

// The running dev build's commit is pinned by playwright.config.ts's
// CF_PAGES_COMMIT_SHA; /version.json is mocked to be newer or identical.
async function mockDeployedBuild(page: import("@playwright/test").Page, commit: string, version: string) {
  await page.route(/\/version\.json/, (route) => route.fulfill({ json: { version, commit } }));
}

test("shows a dot on the profile icon and an update prompt in Settings when a newer build is deployed", async ({ page }) => {
  await mockDeployedBuild(page, "e2e-newer-build", "99.0.0");
  await page.goto("/");
  await waitForWatchListReady(page);

  await expect(page.getByTestId("update-dot")).toBeVisible();

  await page.getByRole("link", { name: /Settings/ }).click();
  await expect(page.getByText("99.0.0 is available")).toBeVisible();
  await expect(page.getByRole("button", { name: "Refresh to Update" })).toBeVisible();
});

test("shows neither the dot nor the prompt when already on the latest build", async ({ page }) => {
  await mockDeployedBuild(page, "e2e-current-build", "1.0.0");
  await page.goto("/");
  await waitForWatchListReady(page);
  await expect(page.getByRole("link", { name: "Settings" })).toBeVisible();
  await expect(page.getByTestId("update-dot")).toHaveCount(0);

  await page.getByRole("link", { name: "Settings" }).click();
  await expect(page.getByText(/^Version \d/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Refresh to Update" })).toHaveCount(0);
});
