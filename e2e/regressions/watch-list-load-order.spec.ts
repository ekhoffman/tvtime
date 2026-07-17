import { test, expect } from "@playwright/test";

// Regression coverage for a Watch List load-order bug: History (Watched)
// used to render its own skeleton (and then real cards) independently of
// the "live trio" (Watch Next/Watch Later/Not Started) - since History
// often resolves first, real watched history could flash at the top of an
// unscrolled page before the mount effect scrolled down to Watch Next.
// Fixed by having History render nothing at all until the live trio is
// equally ready, so only the Watch Next section (plus its own pill-label
// skeleton, see SectionLabelSkeleton in components/ui/SectionLabel.tsx) ever
// shows a loading state.
test("Watch List shows no History skeleton, and a Watch Next label skeleton, while loading", async ({ page }) => {
  // Delays every Supabase REST call so the loading state is observable long
  // enough to assert against, instead of racing a warm dev server's
  // near-instant response.
  await page.route("**/rest/v1/**", async (route) => {
    await new Promise((r) => setTimeout(r, 1500));
    await route.continue();
  });

  await page.goto("/");

  // Watch Next's own skeleton (cards + label) should be visible while
  // loading...
  await expect(page.getByTestId("section-label-skeleton")).toBeVisible();

  // ...but History never gets a skeleton of its own - the only card
  // skeletons on the page belong to the live trio's placeholder block, which
  // renders exactly SKELETON_COUNT (6) of them. If History regressed back to
  // rendering its own skeleton set alongside it, this count would double.
  const cardSkeletons = page.locator(".animate-pulse.rounded-card");
  await expect(cardSkeletons).toHaveCount(6);

  // Once real data lands, the skeletons are replaced by the real "Watch
  // Next" pill label and cards.
  await expect(page.getByText("Watch Next", { exact: true })).toBeVisible({ timeout: 10_000 });
  await expect(page.getByTestId("section-label-skeleton")).not.toBeVisible();
});
