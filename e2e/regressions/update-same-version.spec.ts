import { readFileSync } from "node:fs";
import { test, expect } from "@playwright/test";
import { waitForWatchListReady } from "../fixtures";

const { version } = JSON.parse(readFileSync("package.json", "utf8")) as { version: string };

// Pushes that didn't bump the version were still flagged as updates, because
// builds were compared by commit: the avatar dot appeared, and Settings
// offered an Update to the version already running.
test("a new deploy of the same version isn't offered as an update", async ({ page }) => {
  await page.route(/\/version\.json/, (route) =>
    route.fulfill({
      json: {
        version,
        commit: "e2e-newer-build",
        releases: [{ version, date: "2026-12-19", entries: [{ tag: "FIX", text: "An e2e-only fix" }] }],
      },
    }),
  );
  await page.goto("/");
  await waitForWatchListReady(page);
  await expect(page.getByRole("link", { name: "Settings" })).toBeVisible();
  await expect(page.getByTestId("update-dot")).toHaveCount(0);

  await page.getByRole("link", { name: "Settings" }).click();
  // The mocked note showing proves version.json was read before asserting absence.
  await expect(page.getByText("An e2e-only fix")).toBeVisible();
  await expect(page.getByText(/🎉/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Update" })).toHaveCount(0);
});
