import { test, expect } from "@playwright/test";
import { waitForWatchListReady } from "./fixtures";

// Issue #16. TVMaze has no per-episode IMDb ids, so the chip resolves one via
// TMDB on first open (lib/data/imdb.ts). Every outside request is mocked here:
// no real TMDB key is used, and the cache write-back to the shared episodes
// table is swallowed so a fake id never lands in the production database.
test("Episode Sheet shows an IMDb chip linking to the episode's cast & crew", async ({ page }) => {
  await page.route("https://api.tvmaze.com/shows/*", (route) => {
    // Only the bare /shows/:id lookup - other TVMaze paths pass through.
    if (!/\/shows\/\d+$/.test(new URL(route.request().url()).pathname)) return route.fallback();
    return route.fulfill({ json: { externals: { imdb: "tt9999999" } } });
  });
  await page.route("https://api.themoviedb.org/3/find/*", (route) =>
    route.fulfill({ json: { tv_results: [{ id: 42 }] } }),
  );
  await page.route("https://api.themoviedb.org/3/tv/42/season/*/episode/*/external_ids*", (route) =>
    route.fulfill({ json: { imdb_id: "tt0000001" } }),
  );
  await page.route(/\/rest\/v1\/episodes\?/, (route) =>
    route.request().method() === "PATCH" ? route.fulfill({ status: 204, body: "" }) : route.fallback(),
  );

  await page.goto("/");
  await waitForWatchListReady(page);
  await page.getByRole("link", { name: /:/ }).first().click();
  await expect(page).toHaveURL(/\/episode\/\d+/);

  const chip = page.getByRole("link", { name: /on IMDb/ });
  await expect(chip).toBeVisible();
  await expect(chip).toHaveAttribute("href", /^https:\/\/www\.imdb\.com\/title\/tt\d+\/fullcredits$/);
  await expect(chip).toHaveAttribute("target", "_blank");
});
