import { describe, expect, it } from "vitest";
import { episodeCode, formatAirTime, pad2 } from "@/lib/format";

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
