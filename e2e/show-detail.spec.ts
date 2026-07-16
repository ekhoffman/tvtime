import { test, expect } from "@playwright/test";
import { SEEDED_SHOWS, SEEDED_SHOW_IDS, waitForWatchListReady, waitForPersistence } from "./fixtures";

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await waitForWatchListReady(page);
});

async function openShow(page: import("@playwright/test").Page, name: string) {
  // exact: true - ShowCard also has a "whole card" stretched link whose
  // accessible name is "<show>: <episode>", which would otherwise also
  // substring-match a plain show name and win the .first() race, navigating
  // to the Episode Sheet instead of Show Detail.
  await page.getByRole("link", { name, exact: true }).first().click();
  await page.waitForURL(/\/show\/\d+/);
}

test("About/Episodes tabs both render for a tracked show", async ({ page }) => {
  await openShow(page, SEEDED_SHOWS.hacks);
  await expect(page.getByRole("link", { name: "EPISODES" }).first()).toBeVisible();

  await page.getByRole("link", { name: "EPISODES" }).first().click();
  await expect(page).toHaveURL(/\/episodes$/);
  await expect(page.getByRole("button", { name: /Expand|Collapse/ }).first()).toBeVisible();

  await page.getByRole("link", { name: "ABOUT" }).first().click();
  await expect(page).not.toHaveURL(/\/episodes$/);
});

test("marking an episode watched and back unwatched round-trips cleanly", async ({ page }) => {
  await openShow(page, SEEDED_SHOWS.thePitt);
  await page.getByRole("link", { name: "EPISODES" }).first().click();
  await expect(page).toHaveURL(/\/episodes$/);

  // Expand every collapsed season until an unwatched episode checkmark
  // (aria-pressed="false") is visible - the seeded ~50% split means one
  // exists, but not necessarily in the season auto-expanded on load.
  const unwatchedCheckmark = page.getByRole("button", { name: /^Mark ".*" watched$/, pressed: false }).first();
  for (const expandButton of await page.getByRole("button", { name: "Expand" }).all()) {
    if (await unwatchedCheckmark.isVisible().catch(() => false)) break;
    await expandButton.click();
  }
  await expect(unwatchedCheckmark).toBeVisible();

  const label = await unwatchedCheckmark.getAttribute("aria-label");
  await unwatchedCheckmark.click();
  const nowWatched = page.getByRole("button", { name: label! });
  await expect(nowWatched).toHaveAttribute("aria-pressed", "true");

  // Self-cleaning: tapping an already-watched checkmark opens the Rewatch
  // action sheet rather than toggling directly - "Mark unwatched" restores
  // the pre-test state.
  await nowWatched.click();
  await page.getByRole("button", { name: "Mark unwatched" }).click();
  await expect(page.getByRole("button", { name: label! })).toHaveAttribute("aria-pressed", "false");
  // The unwatch above only updates the UI optimistically - see
  // waitForPersistence's own comment for why this matters as the very last
  // step of a self-cleaning test.
  await waitForPersistence(page);
});

test("toggling Watching off and back on round-trips cleanly", async ({ page }) => {
  // Direct navigation, not openShow via a Watch List card: this test toggles
  // tracking itself, so it must work even if a previous run's cleanup step
  // didn't complete and Silo is currently untracked (and so absent from the
  // Watch List entirely).
  await page.goto(`/show/${SEEDED_SHOW_IDS.silo}`);
  const toggle = page.getByRole("button", { name: /^(Watching|Watched|Not watching)$/ }).first();
  await expect(toggle).toBeVisible();

  // Idempotent start: normalize to "tracked" first if a previous run left it
  // untracked, so the round-trip below always starts from the same state.
  if ((await toggle.textContent())?.trim() === "Not watching") {
    await toggle.click();
    await expect(page.getByRole("button", { name: /^(Watching|Watched)$/ }).first()).toBeVisible();
  }

  await page.getByRole("button", { name: /^(Watching|Watched)$/ }).first().click();
  await expect(page.getByRole("button", { name: "Not watching" }).first()).toBeVisible();

  // Self-cleaning: re-track. findResumePoint naturally resolves back to the
  // same in-progress point for a show with existing watch history, so this
  // doesn't reset progress the way it would for a never-watched show.
  await page.getByRole("button", { name: "Not watching" }).first().click();
  await expect(page.getByRole("button", { name: /^(Watching|Watched)$/ }).first()).toBeVisible();
  // The re-track above only updates the UI optimistically - see
  // waitForPersistence's own comment for why this matters as the very last
  // step of a self-cleaning test.
  await waitForPersistence(page);
});
