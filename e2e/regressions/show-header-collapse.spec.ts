import { test, expect } from "@playwright/test";
import { SEEDED_SHOWS, waitForWatchListReady } from "../fixtures";

// Regression coverage for the Show Detail collapsing-header bug (see
// docs/collapsed-header-notes.md for the Next.js-era history, and this
// session's actual root cause on the current Vite app: <body> had a
// redundant overflow-x-hidden alongside <html>'s, which per the CSS overflow
// spec forces the other axis's `visible` computed value to `auto` instead -
// silently turning <body> into its own second, viewport-clipped scroll
// container. That broke every window.scrollY-based check on routes (like
// Show Detail) that don't own their own internal scroll container, since
// the window itself stopped actually scrolling.
//
// Silo is used here (not Hacks/The Pitt) because it has the most seasons -
// see AGENTS.md's "Test account" section, seeded specifically for scroll
// height on this page.
test("collapses into the fixed compact bar on scroll, and un-collapses back up", async ({ page }) => {
  await page.goto("/");
  await waitForWatchListReady(page);
  // exact: true - ShowCard's whole-card stretched link has a composite
  // accessible name ("Silo: <episode>") that would otherwise substring-match
  // too and win .first(), navigating to the Episode Sheet instead.
  await page.getByRole("link", { name: SEEDED_SHOWS.silo, exact: true }).first().click();
  await page.waitForURL(/\/show\/\d+/);

  // ShowHeader renders duplicate-content copies of its badge/tabs (hero +
  // collapsed bar) - scoped by data-testid rather than role/name, since CSS
  // visibility:hidden removes an element from the accessibility tree, which
  // would otherwise make a plain getByRole(...).first() silently start
  // resolving to whichever copy happens to be visible instead of a specific
  // one once collapsed toggles (see ShowHeader.tsx's own comment on this).
  const heroBlock = page.getByTestId("show-header-hero");
  const collapsedBar = page.getByTestId("show-header-collapsed-bar");
  const collapsedBadge = collapsedBar.getByRole("button", { name: /^(Watching|Watched)$/ });
  // The hero's own tabs row (ABOUT/EPISODES) - toggles to visibility:hidden
  // (not display:none) once collapsed, per the "duplicate tail" fix in
  // docs/collapsed-header-notes.md, so it must become non-visible without
  // the page's scroll height changing.
  const heroTabs = heroBlock.getByRole("link", { name: "EPISODES" });

  await expect(collapsedBadge).toBeHidden();
  await expect(heroTabs).toBeVisible();

  // window.scrollY, not a nested container - Show Detail isn't wrapped in
  // TabsLayout's own scroll container (see App.tsx's routing).
  await page.evaluate(() => window.scrollTo({ top: 600 }));
  await expect
    .poll(() => page.evaluate(() => window.scrollY))
    .toBeGreaterThan(0);

  await expect(collapsedBadge).toBeVisible();
  await expect(heroTabs).toBeHidden();

  await page.evaluate(() => window.scrollTo({ top: 0 }));
  await expect(collapsedBadge).toBeHidden();
  await expect(heroTabs).toBeVisible();
});

test("navigating from the Watch List always opens Show Detail scrolled to the top", async ({ page }) => {
  await page.goto("/");
  await waitForWatchListReady(page);
  // Force real scroll room on the Watch List before navigating away, so a
  // failure to reset would be observable rather than accidentally already
  // at 0.
  await page.evaluate(() => document.getElementById("tab-scroll-container")?.scrollTo(0, 300));

  // exact: true - ShowCard's whole-card stretched link has a composite
  // accessible name ("Silo: <episode>") that would otherwise substring-match
  // too and win .first(), navigating to the Episode Sheet instead.
  await page.getByRole("link", { name: SEEDED_SHOWS.silo, exact: true }).first().click();
  await page.waitForURL(/\/show\/\d+/);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
});
