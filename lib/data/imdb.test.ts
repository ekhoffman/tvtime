import { describe, expect, it } from "vitest";
import { imdbCreditsUrl, needsImdbLookup } from "@/lib/data/imdb";
import type { EpisodeDetail } from "@/lib/data/types";

const NOW = new Date("2026-09-18T12:00:00Z").getTime();
const DAY = 24 * 60 * 60 * 1000;

function episode(overrides: Partial<EpisodeDetail> = {}): EpisodeDetail {
  return {
    id: 1,
    showId: 1,
    seasonId: 1,
    seasonNumber: 4,
    episodeNumber: 1,
    name: "Yes, And",
    summary: "",
    airdate: "2025-04-03",
    isSpecial: false,
    watched: false,
    watchCount: 0,
    showName: "Hacks",
    episodeIds: [1],
    showTracked: true,
    ...overrides,
  };
}

describe("imdbCreditsUrl", () => {
  it("links to the episode's full cast & crew page", () => {
    expect(imdbCreditsUrl("tt1234567")).toBe("https://www.imdb.com/title/tt1234567/fullcredits");
  });
});

describe("needsImdbLookup", () => {
  it("looks up a regular episode that has never been checked", () => {
    expect(needsImdbLookup(episode(), NOW)).toBe(true);
  });

  it("skips an episode whose IMDb id is already cached", () => {
    expect(needsImdbLookup(episode({ imdbId: "tt1234567" }), NOW)).toBe(false);
  });

  it("skips specials and unnumbered episodes", () => {
    expect(needsImdbLookup(episode({ isSpecial: true, episodeNumber: null }), NOW)).toBe(false);
    expect(needsImdbLookup(episode({ episodeNumber: null }), NOW)).toBe(false);
  });

  it("doesn't retry a recent miss, but does once it's a week old", () => {
    const checked = (daysAgo: number) => new Date(NOW - daysAgo * DAY).toISOString();
    expect(needsImdbLookup(episode({ imdbCheckedAt: checked(2) }), NOW)).toBe(false);
    expect(needsImdbLookup(episode({ imdbCheckedAt: checked(8) }), NOW)).toBe(true);
  });
});
