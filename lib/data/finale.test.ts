import { describe, expect, it } from "vitest";
import { computeFinales, withFinaleBadge } from "@/lib/data/finale";
import type { Episode } from "@/lib/data/types";

function episode(id: number, seasonNumber: number, episodeNumber: number): Episode {
  return { id, showId: 1, seasonId: seasonNumber, seasonNumber, episodeNumber, name: `E${id}`, summary: "", airdate: "2026-01-01", isSpecial: false };
}

// Episode ids encode season*100 + episode, for readable expectations.
function season(seasonNumber: number, count: number): Episode[] {
  return Array.from({ length: count }, (_, i) => episode(seasonNumber * 100 + i + 1, seasonNumber, i + 1));
}

describe("computeFinales", () => {
  it("marks the episode matching the season's planned episode count, even while the season is still airing", () => {
    const finales = computeFinales(season(2, 8), "Running", new Map([[2, 8]]));
    expect([...finales]).toEqual([[208, "season"]]);
  });

  it("marks nothing while the season's final episode isn't listed yet", () => {
    const finales = computeFinales(season(2, 5), "Running", new Map([[2, 8]]));
    expect(finales.size).toBe(0);
  });

  it("marks nothing for a running show's latest season when the planned length is unknown", () => {
    // e.g. Chicago Fire S15 - TVMaze has no episodeOrder, so the newest
    // listed episode could just be the newest one announced so far.
    const finales = computeFinales(season(15, 10), "Running", new Map([[15, null]]));
    expect(finales.size).toBe(0);
  });

  it("marks an earlier season's last episode once a later season exists, even without a planned length", () => {
    const finales = computeFinales([...season(1, 10), ...season(2, 3)], "Running", new Map());
    expect(finales.get(110)).toBe("season");
    expect(finales.has(203)).toBe(false);
  });

  it("ignores a stale planned length smaller than what's actually listed", () => {
    // Season extended after TVMaze's episodeOrder was set - episode 8 of a
    // now-10-episode season isn't the finale.
    const finales = computeFinales(season(1, 10), "Running", new Map([[1, 8]]));
    expect(finales.size).toBe(0);
  });

  it("marks the last episode of an Ended show as the series finale, and earlier seasons' as season finales", () => {
    const finales = computeFinales([...season(1, 10), ...season(2, 8)], "Ended", new Map([[1, null], [2, null]]));
    expect(finales.get(110)).toBe("season");
    expect(finales.get(208)).toBe("series");
    expect(finales.size).toBe(2);
  });

  it("only calls it a series finale for Ended shows, not ones whose status is undetermined", () => {
    const finales = computeFinales(season(1, 3), "To Be Determined", new Map([[1, 3]]));
    expect(finales.get(103)).toBe("season");
  });

  it("marks a one-episode season's only episode as its finale", () => {
    const finales = computeFinales(season(1, 1), "Ended", new Map([[1, 1]]));
    expect(finales.get(101)).toBe("series");
  });
});

describe("withFinaleBadge", () => {
  it("outranks PREMIERE (and every other badge) for a finale", () => {
    expect(withFinaleBadge({ ...episode(1, 1, 1), finale: "season" }, "PREMIERE")).toBe("FINALE");
    expect(withFinaleBadge({ ...episode(1, 1, 1), finale: "series" }, "LATEST")).toBe("SERIES_FINALE");
  });

  it("passes the fallback through for a non-finale", () => {
    expect(withFinaleBadge(episode(1, 1, 1), "PREMIERE")).toBe("PREMIERE");
    expect(withFinaleBadge(episode(1, 1, 2), null)).toBeNull();
  });
});
