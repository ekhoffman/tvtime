import { describe, expect, it, vi, afterEach } from "vitest";
import { getAdjacentEpisodeIds, hasAired, today } from "@/lib/data/episode-utils";
import type { EpisodeDetail } from "@/lib/data/types";

describe("today", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("returns a date-only string in UTC", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-07-05T23:30:00Z"));
    expect(today()).toBe("2026-07-05");
  });
});

describe("hasAired", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("treats an empty airdate as not aired", () => {
    expect(hasAired("")).toBe(false);
  });

  it("treats a past date as aired", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-07-05T00:00:00Z"));
    expect(hasAired("2026-07-01")).toBe(true);
  });

  it("treats today as aired", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-07-05T12:00:00Z"));
    expect(hasAired("2026-07-05")).toBe(true);
  });

  it("treats a future date as not aired", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-07-05T00:00:00Z"));
    expect(hasAired("2026-07-06")).toBe(false);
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
