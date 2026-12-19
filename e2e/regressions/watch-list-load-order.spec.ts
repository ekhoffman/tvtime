import { test, expect } from "@playwright/test";

// Regression coverage for two Watch List load-order bugs, both in how
// History (Watched) and the "live trio" (Watch Next/Watch Later/Not
// Started) resolve independently (see WatchListStore's historyLoaded/
// liveTrioLoaded):
//
// 1. History used to render its own skeleton (and then real cards)
//    regardless of the live trio's state - since History often resolves
//    first, real watched history could flash at the top of an unscrolled
//    page before the mount effect scrolled down to Watch Next. Fixed by
//    giving History no skeleton of its own and keeping it invisible until
//    the live trio is equally ready.
// 2. That first fix then broke the scroll-to-Watch-Next "jump" itself: History
//    was gated out of the DOM entirely until `ready`, so the mount effect's
//    scrollToTarget measured watchNextRef's position BEFORE History's real
//    height existed - landing the jump on History instead of Watch Next once
//    History's content popped in afterward. Fixed by mounting History as soon
//    as historyLoaded (not `ready`) and only toggling its visibility, so its
//    real height is already in the DOM when the scroll math runs (see
//    WatchListView.tsx's combined "relative" wrapper for the full
//    explanation).
test("Watch List shows only a Watch Next skeleton while loading, then lands scrolled to Watch Next", async ({
  page,
}) => {
  // History resolves well before the live trio - the exact staggering that
  // exposed both bugs above (a same-speed delay for both requests wasn't
  // enough to reproduce bug 2 during manual testing).
  await page.route("**/rest/v1/**", async (route) => {
    const isHistoryish = route.request().url().includes("watched_episodes");
    await new Promise((r) => setTimeout(r, isHistoryish ? 300 : 1500));
    await route.continue();
  });

  // This is about the first-ever open (no on-device copy - see
  // watch-list-instant-open.spec.ts for the reopen case), so make sure
  // there's nothing saved for the app to show instead of the skeleton.
  await page.addInitScript(() => {
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith("tvtime:watch-list-cache:")) localStorage.removeItem(key);
    }
  });

  await page.goto("/");

  // Watch Next's own skeleton (cards + label) should be visible while
  // loading...
  await expect(page.getByTestId("section-label-skeleton")).toBeVisible();

  // ...but History never gets a skeleton of its own, nor leaks its real
  // content early - the only card skeletons on the page belong to the live
  // trio's placeholder block, which renders exactly SKELETON_COUNT (6) of
  // them. If History regressed back to rendering its own skeleton (or its
  // real cards) alongside it, this count would change.
  const cardSkeletons = page.locator(".animate-pulse.rounded-card");
  await expect(cardSkeletons).toHaveCount(6);

  // Once real data lands, the skeletons are replaced by the real "Watch
  // Next" pill label and cards - and critically, without any manual
  // scrolling, that label must already be within the viewport (not just
  // "visible" in Playwright's CSS sense, which off-screen elements satisfy
  // too) - this is what bug 2 above broke.
  const watchNextLabel = page.getByText("Watch Next", { exact: true });
  await expect(watchNextLabel).toBeVisible({ timeout: 10_000 });
  await expect(page.getByTestId("section-label-skeleton")).not.toBeVisible();
  await expect(watchNextLabel).toBeInViewport();
});
