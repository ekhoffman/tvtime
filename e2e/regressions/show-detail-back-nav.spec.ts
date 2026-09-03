import { test, expect } from "@playwright/test";
import { SEEDED_SHOWS } from "../fixtures";

// Regression coverage for issue #11: Show Detail's back button was a
// hardcoded `<Link to="/">` (ShowHeader.tsx), so tapping it always landed on
// the Watch List regardless of where the show was opened from - most
// visibly wrong from Search, whose results (SearchResultRow) link straight
// to /show/:id with no location.state of their own. Fixed by making the
// back button call navigate(-1) instead (falling back to "/" only for a
// direct/deep-link entry, i.e. location.key === "default").
test("back navigation from Show Detail returns to Search when opened from Search", async ({ page }) => {
  await page.goto("/search");
  await page.getByLabel("Search shows").fill(SEEDED_SHOWS.thePitt);

  // SearchResultRow's link has a composite accessible name ("The Pitt The
  // Pitt 2025 · HBO Max" - poster alt + title + year/network), so there's no
  // exact match on the show name alone (unlike ShowCard's link on the Watch
  // List below). "The Pitt" itself is the top/first result for this query.
  await page.getByRole("link").filter({ hasText: SEEDED_SHOWS.thePitt }).first().click();
  await page.waitForURL(/\/show\/\d+/);

  await page.getByRole("button", { name: "Back" }).click();
  // Only the route is asserted here, not the search query text - SearchView
  // unmounts on navigation to /show/:id (it's outside TabsLayout, per
  // App.tsx's routing) and its `query` is local component state, so it
  // resets on remount regardless of this fix.
  await page.waitForURL("/search");
  await expect(page.getByLabel("Search shows")).toBeVisible();
});

test("back navigation from Show Detail returns to the Watch List when opened from there", async ({ page }) => {
  await page.goto("/");
  await page.waitForLoadState("networkidle");

  await page.getByRole("link", { name: SEEDED_SHOWS.thePitt, exact: true }).first().click();
  await page.waitForURL(/\/show\/\d+/);

  await page.getByRole("button", { name: "Back" }).click();
  await page.waitForURL("/");
});
