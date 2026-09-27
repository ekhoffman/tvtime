import { describe, expect, it } from "vitest";
import { compareVersions, formatReleaseDate, isRelease, releasesBehind, releaseVersionLabel, statusEmoji, type Release } from "@/lib/pwa/releases";

const release = (version: string): Release => ({ version, date: "2026-09-18", entries: [] });

describe("compareVersions", () => {
  it("compares numerically, not as strings", () => {
    expect(compareVersions("2.10.0", "2.9.0")).toBeGreaterThan(0);
    expect(compareVersions("2.4.35", "2.4.36")).toBeLessThan(0);
    expect(compareVersions("2.4.36", "2.4.36")).toBe(0);
  });
});

describe("releasesBehind", () => {
  const releases = [release("2.4.38"), release("2.4.36"), release("2.4.35"), release("2.4.30")];

  it("is 0 when up to date, whatever the release list says", () => {
    expect(releasesBehind("2.4.30", releases, false)).toBe(0);
  });

  it("counts releases published after the current version", () => {
    expect(releasesBehind("2.4.36", releases, true)).toBe(1);
    expect(releasesBehind("2.4.30", releases, true)).toBe(3);
  });

  it("counts by releases, not version distance", () => {
    expect(releasesBehind("2.4.35", [release("2.4.99"), release("2.4.35")], true)).toBe(1);
  });

  it("is at least 1 when outdated but there's no newer release entry", () => {
    expect(releasesBehind("2.4.38", releases, true)).toBe(1);
    expect(releasesBehind("2.4.38", [], true)).toBe(1);
  });
});

describe("releaseVersionLabel", () => {
  it("is just the release's version when it's the newest", () => {
    expect(releaseVersionLabel("2.4.41", "2.4.41")).toBe("2.4.41");
  });

  it("is a range when newer versions shipped without notes of their own", () => {
    expect(releaseVersionLabel("2.4.41", "2.4.44")).toBe("2.4.41–2.4.44");
  });

  it("never ranges backwards", () => {
    expect(releaseVersionLabel("2.4.41", "2.4.30")).toBe("2.4.41");
  });
});

describe("statusEmoji", () => {
  it("maps how far behind to a mood", () => {
    expect(statusEmoji(0)).toBe("🎉");
    expect(statusEmoji(1)).toBe("😕");
    expect(statusEmoji(2)).toBe("😟");
    expect(statusEmoji(3)).toBe("😟");
    expect(statusEmoji(4)).toBe("😢");
    expect(statusEmoji(9)).toBe("😢");
  });
});

describe("formatReleaseDate", () => {
  it("formats as short month and day", () => {
    expect(formatReleaseDate("2026-09-18")).toBe("Sep 18");
  });
});

describe("isRelease", () => {
  it("accepts a well-formed release and rejects malformed ones", () => {
    expect(isRelease({ version: "1.0.0", date: "2026-01-01", entries: [{ tag: "FIX", text: "x" }] })).toBe(true);
    expect(isRelease({ version: "1.0.0", date: "2026-01-01", entries: [{ tag: "WAT", text: "x" }] })).toBe(false);
    expect(isRelease({ version: 1 })).toBe(false);
    expect(isRelease(null)).toBe(false);
  });
});
