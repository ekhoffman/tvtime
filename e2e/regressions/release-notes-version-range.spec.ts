import { test, expect } from "@playwright/test";
import { waitForWatchListReady } from "../fixtures";

// Issue #18: behind-the-scenes deploys bump the version without adding a
// release notes entry, so the "What's new" pill used to show an older version
// than the app itself and the notes looked stale. The pill now spans up to the
// newest deployed version.
test("What's new pill spans up to the deployed version when newer builds have no notes", async ({ page }) => {
  await page.route(/\/version\.json/, (route) =>
    route.fulfill({
      json: {
        version: "99.0.5",
        commit: "e2e-newer-build",
        releases: [{ version: "99.0.0", date: "2026-09-18", entries: [{ tag: "FIX", text: "An e2e-only fix" }] }],
      },
    }),
  );
  await page.goto("/");
  await waitForWatchListReady(page);

  await page.getByRole("link", { name: /Settings/ }).click();
  await expect(page.getByText("What's new")).toBeVisible();
  await expect(page.getByText("99.0.0–99.0.5", { exact: true })).toBeVisible();
});
