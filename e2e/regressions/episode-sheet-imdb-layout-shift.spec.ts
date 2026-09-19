import { test, expect } from "@playwright/test";
import { waitForWatchListReady } from "../fixtures";

// The IMDb chip renders late (after a TMDB lookup). The "Episode Info" row
// used to be only as tall as its label until the chip arrived, so the chip
// appearing pushed the summary down. Same mocks as e2e/episode-imdb-link.spec.ts,
// but the last lookup is held back so the position can be read both before and
// after the chip shows up.
test("Episode Sheet summary doesn't move when the IMDb chip appears", async ({ page }) => {
  let releaseLookup!: () => void;
  const lookupGate = new Promise<void>((resolve) => (releaseLookup = resolve));

  await page.route("https://api.tvmaze.com/shows/*", (route) => {
    if (!/\/shows\/\d+$/.test(new URL(route.request().url()).pathname)) return route.fallback();
    return route.fulfill({ json: { externals: { imdb: "tt9999999" } } });
  });
  await page.route("https://api.themoviedb.org/3/find/*", (route) =>
    route.fulfill({ json: { tv_results: [{ id: 42 }] } }),
  );
  await page.route("https://api.themoviedb.org/3/tv/42/season/*/episode/*/external_ids*", async (route) => {
    await lookupGate;
    return route.fulfill({ json: { imdb_id: "tt0000001" } });
  });
  await page.route(/\/rest\/v1\/episodes\?/, (route) =>
    route.request().method() === "PATCH" ? route.fulfill({ status: 204, body: "" }) : route.fallback(),
  );

  await page.goto("/");
  await waitForWatchListReady(page);
  await page.getByRole("link", { name: /:/ }).first().click();
  await expect(page).toHaveURL(/\/episode\/\d+/);

  const chip = page.getByRole("link", { name: /on IMDb/ });
  const summary = page.locator("p.leading-relaxed").first();
  await expect(summary).toBeVisible();
  await expect(chip).toHaveCount(0);
  const before = (await summary.boundingBox())!.y;

  releaseLookup();
  await expect(chip).toBeVisible();
  const after = (await summary.boundingBox())!.y;

  expect(after).toBe(before);
});
