import { describe, expect, it } from "vitest";
import { findResumePoint, isShowFullyWatched, resolveEpisodeWatchCount, resolveEpisodeWatched, resolveSeason } from "@/lib/state/watch-list-derivations";
import type { EpisodeWatchSource } from "@/lib/state/watch-list-derivations";
import type { EpisodeWithWatchState, Season } from "@/lib/data/types";

function daysAgo(n: number): string {
  return new Date(Date.now() - n * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

function episode(id: number, overrides: Partial<EpisodeWithWatchState> = {}): EpisodeWithWatchState {
  return {
    id,
    showId: 1,
    seasonId: 1,
    seasonNumber: 1,
    episodeNumber: id,
    name: `Episode ${id}`,
    summary: "",
    airdate: daysAgo(1),
    isSpecial: false,
    watched: false,
    watchCount: 0,
    ...overrides,
  };
}

function season(episodes: EpisodeWithWatchState[], overrides: Partial<Season> = {}): Season {
  return {
    id: 1,
    showId: 1,
    number: 1,
    episodeCount: episodes.length,
    watchedCount: 0,
    progressTotal: 0,
    expanded: true,
    isSpecials: false,
    episodes,
    ...overrides,
  };
}

// Builds a store stand-in with sensible "knows nothing" defaults, overridden
// per test - avoids every test having to implement all five members of
// EpisodeWatchSource just to exercise the one that matters to it.
function source(overrides: Partial<EpisodeWatchSource> = {}): EpisodeWatchSource {
  return {
    findWatchedIndex: () => null,
    findLocalOverride: () => null,
    findLiveCard: () => null,
    findQueuedEpisode: () => null,
    findRewatchStartedAt: () => null,
    sections: { watched: [] },
    ...overrides,
  };
}

describe("resolveEpisodeWatched", () => {
  it("is watched when the store's watched section has it", () => {
    const e = episode(1, { watched: false });
    const store = source({ findWatchedIndex: (id) => (id === 1 ? 0 : null), sections: { watched: [{ watchCount: 1 }] } });
    expect(resolveEpisodeWatched(e, store)).toBe(true);
  });

  it("defers to a local override when present", () => {
    const e = episode(1, { watched: false });
    const store = source({ findLocalOverride: () => ({ watched: true, watchCount: 2 }) });
    expect(resolveEpisodeWatched(e, store)).toBe(true);
  });

  it("is unwatched when the store has it as a live or queued card, regardless of the static flag", () => {
    const e = episode(1, { watched: true });
    const store = source({ findLiveCard: (id) => (id === 1 ? { section: "watchNext", index: 0 } : null) });
    expect(resolveEpisodeWatched(e, store)).toBe(false);
  });

  it("falls back to the episode's own static flag when the store knows nothing about it", () => {
    const e = episode(1, { watched: true });
    expect(resolveEpisodeWatched(e, source())).toBe(true);
  });

  it("ignores a watched-section entry that predates an active rewatch, falling back to the fresh static flag", () => {
    // The Watched section is permanent history, so a pre-rewatch watch stays
    // in sections.watched even after the show's rewatch starts - it
    // shouldn't count as watched for this cycle. episode.watched (from
    // getSeasons' own boundary-filtered query) already correctly reads false.
    const e = episode(1, { watched: false });
    const store = source({
      findWatchedIndex: (id) => (id === 1 ? 0 : null),
      findRewatchStartedAt: (showId) => (showId === 1 ? daysAgo(1) : null),
      sections: { watched: [{ watchCount: 1, watchedAt: daysAgo(5) }] },
    });
    expect(resolveEpisodeWatched(e, store)).toBe(false);
  });

  it("still counts a watched-section entry from on/after the rewatch boundary", () => {
    const e = episode(1, { watched: false });
    const store = source({
      findWatchedIndex: (id) => (id === 1 ? 0 : null),
      findRewatchStartedAt: (showId) => (showId === 1 ? daysAgo(5) : null),
      sections: { watched: [{ watchCount: 1, watchedAt: daysAgo(1) }] },
    });
    expect(resolveEpisodeWatched(e, store)).toBe(true);
  });
});

describe("resolveEpisodeWatchCount", () => {
  it("reads the watch count from the store's watched section when present", () => {
    const e = episode(1, { watchCount: 1 });
    const store = source({ findWatchedIndex: () => 0, sections: { watched: [{ watchCount: 5 }] } });
    expect(resolveEpisodeWatchCount(e, store)).toBe(5);
  });

  it("ignores a watched-section entry that predates an active rewatch, falling back to the fresh static count", () => {
    const e = episode(1, { watchCount: 0 });
    const store = source({
      findWatchedIndex: (id) => (id === 1 ? 0 : null),
      findRewatchStartedAt: (showId) => (showId === 1 ? daysAgo(1) : null),
      sections: { watched: [{ watchCount: 5, watchedAt: daysAgo(5) }] },
    });
    expect(resolveEpisodeWatchCount(e, store)).toBe(0);
  });

  it("defers to a local override's watch count when present", () => {
    const e = episode(1, { watchCount: 1 });
    const store = source({ findLocalOverride: () => ({ watched: true, watchCount: 3 }) });
    expect(resolveEpisodeWatchCount(e, store)).toBe(3);
  });

  it("falls back to the episode's own static watch count", () => {
    const e = episode(1, { watchCount: 2 });
    expect(resolveEpisodeWatchCount(e, source())).toBe(2);
  });
});

describe("resolveSeason", () => {
  it("recomputes watchedCount and progressTotal from resolved per-episode state", () => {
    const e1 = episode(1, { watched: false, airdate: daysAgo(1) });
    const e2 = episode(2, { watched: false, airdate: daysAgo(1) });
    const e3 = episode(3, { watched: false, airdate: daysAgo(-30) }); // unaired
    const s = season([e1, e2, e3]);
    // e1 resolves watched via the store; e2/e3 fall back to their static flags (false)
    const store = source({ findWatchedIndex: (id) => (id === 1 ? 0 : null), sections: { watched: [{ watchCount: 1 }] } });

    const resolved = resolveSeason(s, store);

    expect(resolved.watchedCount).toBe(1);
    // progressTotal counts aired-or-watched: e1 (watched) + e2 (aired) = 2, e3 excluded (unaired, unwatched)
    expect(resolved.progressTotal).toBe(2);
    expect(resolved.episodes.find((e) => e.id === 1)?.watched).toBe(true);
  });

  it("returns the season unchanged when it has no episodes", () => {
    const s = season([], { episodeCount: 0 });
    expect(resolveSeason(s, source())).toBe(s);
  });
});

describe("isShowFullyWatched", () => {
  // Regression for issue #12: a brand-new/episode-less show (nothing has
  // aired or been catalogued yet, so it has zero seasons) was reading as
  // "Watched" with a pre-checked show-level checkmark on Show Detail, purely
  // because Array.prototype.every() vacuously returns true on an empty
  // array - the same trap resolveSeason's 0/0 guard exists for, one level up.
  it("is false for a show with no seasons at all", () => {
    expect(isShowFullyWatched([], source())).toBe(false);
  });

  it("is false for a show whose only season has no episode data yet", () => {
    const s = season([], { episodeCount: 0 });
    expect(isShowFullyWatched([s], source())).toBe(false);
  });

  it("is false when at least one episode is unwatched", () => {
    const s = season([episode(1, { watched: true }), episode(2, { watched: false })]);
    expect(isShowFullyWatched([s], source())).toBe(false);
  });

  it("is true when every season is fully watched", () => {
    const s1 = season([episode(1, { watched: true })], { number: 1 });
    const s2 = season([episode(2, { watched: true })], { number: 2 });
    expect(isShowFullyWatched([s1, s2], source())).toBe(true);
  });
});

describe("findResumePoint", () => {
  it("resolves to the first unwatched episode in air order across seasons", () => {
    const s1 = season([episode(1, { watched: true }), episode(2, { seasonNumber: 1, episodeNumber: 2 })], { number: 1 });
    const s2 = season([episode(3, { seasonNumber: 2, episodeNumber: 1 })], { number: 2 });

    const resume = findResumePoint([s1, s2], source());

    expect(resume?.episode.id).toBe(2);
    expect(resume?.upcoming.map((e) => e.id)).toEqual([3]);
  });

  it("excludes specials from being picked as the resume point", () => {
    const special = episode(1, { isSpecial: true, seasonNumber: 0, episodeNumber: null });
    const real = episode(2, { seasonNumber: 1, episodeNumber: 1 });
    const s = season([special, real], { number: 1 });

    const resume = findResumePoint([s], source());

    expect(resume?.episode.id).toBe(2);
  });

  it("returns null when everything is already watched", () => {
    const s = season([episode(1, { watched: true })], { number: 1 });
    expect(findResumePoint([s], source())).toBeNull();
  });
});
