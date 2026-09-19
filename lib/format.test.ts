import { describe, expect, it } from "vitest";
import { episodeCode, formatAirTime, formatWatchTime, pad2 } from "@/lib/format";

describe("pad2", () => {
  it("pads single digits with a leading zero", () => {
    expect(pad2(3)).toBe("03");
  });

  it("leaves two-digit numbers unchanged", () => {
    expect(pad2(12)).toBe("12");
  });
});

describe("episodeCode", () => {
  it("formats a season/episode pair", () => {
    expect(episodeCode(1, 3)).toBe("S01 · E03");
  });

  it("pads both season and episode numbers", () => {
    expect(episodeCode(10, 2)).toBe("S10 · E02");
  });

  it("returns null for specials (null episode number)", () => {
    expect(episodeCode(1, null)).toBeNull();
  });
});

describe("formatAirTime", () => {
  it("converts a 24-hour PM time to 12-hour form", () => {
    expect(formatAirTime("21:00")).toBe("9:00 PM");
  });

  it("converts a 24-hour AM time to 12-hour form", () => {
    expect(formatAirTime("09:30")).toBe("9:30 AM");
  });

  it("formats midnight as 12 AM", () => {
    expect(formatAirTime("00:00")).toBe("12:00 AM");
  });

  it("formats noon as 12 PM", () => {
    expect(formatAirTime("12:00")).toBe("12:00 PM");
  });

  it("returns null for an empty or malformed time", () => {
    expect(formatAirTime("")).toBeNull();
    expect(formatAirTime("not-a-time")).toBeNull();
  });
});

describe("formatWatchTime", () => {
  it("shows minutes under an hour", () => {
    expect(formatWatchTime(0)).toBe("0m");
    expect(formatWatchTime(45)).toBe("45m");
  });

  it("shows hours and minutes under a day", () => {
    expect(formatWatchTime(200)).toBe("3h 20m");
  });

  it("shows days and hours from a day up", () => {
    expect(formatWatchTime(24 * 60)).toBe("1d 0h");
    expect(formatWatchTime(12 * 24 * 60 + 4 * 60 + 30)).toBe("12d 4h");
  });
});
