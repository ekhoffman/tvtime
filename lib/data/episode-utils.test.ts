import { describe, expect, it, vi, afterEach, beforeEach } from "vitest";
import { getAdjacentEpisodeIds, hasAired, toAirstampOrNull, today } from "@/lib/data/episode-utils";
import type { EpisodeDetail } from "@/lib/data/types";

// today()/hasAired() are meant to read against the viewer's *local* calendar
// day (see episode-utils.ts's comment), so these tests pin TZ explicitly
// rather than trusting whatever timezone happens to run the suite - a UTC
// CI box would otherwise never catch a UTC-vs-local regression here.
describe("today", () => {
  const originalTZ = process.env.TZ;

  beforeEach(() => {
    process.env.TZ = "America/Los_Angeles";
  });

  afterEach(() => {
    vi.useRealTimers();
    process.env.TZ = originalTZ;
  });

  it("returns a date-only string in the viewer's local calendar day", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-07-05T19:00:00Z")); // noon PDT
    expect(today()).toBe("2026-07-05");
  });

  it("does not roll over to tomorrow just because UTC already has", () => {
    // Regression for the Lioness/Vigil bug report: 8pm PDT on the 5th is
    // already 3am UTC on the 6th, but it's still "the 5th" to the viewer.
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-07-06T03:00:00Z")); // 8pm PDT on the 5th
    expect(today()).toBe("2026-07-05");
  });
});

describe("hasAired", () => {
  const originalTZ = process.env.TZ;

  beforeEach(() => {
    process.env.TZ = "America/Los_Angeles";
  });

  afterEach(() => {
    vi.useRealTimers();
    process.env.TZ = originalTZ;
  });

  it("treats an empty airdate as not aired", () => {
    expect(hasAired({ airdate: "" })).toBe(false);
  });

  it("treats a past date as aired", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-07-05T19:00:00Z")); // noon PDT on the 5th
    expect(hasAired({ airdate: "2026-07-01" })).toBe(true);
  });

  it("treats today as aired", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-07-05T19:00:00Z")); // noon PDT on the 5th
    expect(hasAired({ airdate: "2026-07-05" })).toBe(true);
  });

  it("treats a future date as not aired", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-07-05T19:00:00Z")); // noon PDT on the 5th
    expect(hasAired({ airdate: "2026-07-06" })).toBe(false);
  });

  it("does not treat an episode airing later today (local) as already aired just because UTC has crossed midnight", () => {
    // Same regression as above, exercised through hasAired: an 8pm-PDT
    // viewer whose UTC clock has already ticked into the 6th shouldn't see
    // a "the 6th" episode as aired yet.
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-07-06T03:00:00Z")); // 8pm PDT on the 5th
    expect(hasAired({ airdate: "2026-07-06" })).toBe(false);
  });

  // An 8pm ET episode on the 5th: airstamp is 00:00 UTC on the 6th.
  const primetime = { airdate: "2026-07-05", airstamp: "2026-07-06T00:00:00+00:00" };

  it("with an airstamp, doesn't count an episode as aired earlier on its airdate", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-07-05T16:00:00Z")); // 9am PDT on the 5th
    expect(hasAired(primetime)).toBe(false);
  });

  it("with an airstamp, counts an episode as aired once that moment passes", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-07-06T00:00:00Z")); // 5pm PDT on the 5th = 8pm EDT
    expect(hasAired(primetime)).toBe(true);
  });
});

describe("toAirstampOrNull", () => {
  it("keeps TVMaze's airstamp when the episode has a set air time", () => {
    expect(toAirstampOrNull({ airtime: "20:00", airstamp: "2026-10-01T00:00:00+00:00" })).toBe("2026-10-01T00:00:00+00:00");
  });

  it("drops the placeholder noon-UTC airstamp TVMaze sends when there's no air time", () => {
    expect(toAirstampOrNull({ airtime: "", airstamp: "2025-12-25T12:00:00+00:00" })).toBeNull();
  });
});

describe("getAdjacentEpisodeIds", () => {
  function episode(id: number, episodeIds: number[]): EpisodeDetail {
    return {
      id,
      showId: 1,
      seasonId: 1,
      seasonNumber: 1,
      episodeNumber: 1,
      name: "Episode",
      summary: "",
      airdate: "2026-01-01",
      isSpecial: false,
      watched: false,
      watchCount: 0,
      showName: "Show",
      episodeIds,
      showTracked: false,
    };
  }

  it("returns null prevId at the start of the list", () => {
    const { prevId, nextId } = getAdjacentEpisodeIds(episode(1, [1, 2, 3]));
    expect(prevId).toBeNull();
    expect(nextId).toBe(2);
  });

  it("returns both neighbors in the middle of the list", () => {
    const { prevId, nextId } = getAdjacentEpisodeIds(episode(2, [1, 2, 3]));
    expect(prevId).toBe(1);
    expect(nextId).toBe(3);
  });

  it("returns null nextId at the end of the list", () => {
    const { prevId, nextId } = getAdjacentEpisodeIds(episode(3, [1, 2, 3]));
    expect(prevId).toBe(2);
    expect(nextId).toBeNull();
  });

  it("returns both null when the episode isn't in its own list", () => {
    const { prevId, nextId } = getAdjacentEpisodeIds(episode(99, [1, 2, 3]));
    expect(prevId).toBeNull();
    expect(nextId).toBeNull();
  });
});
