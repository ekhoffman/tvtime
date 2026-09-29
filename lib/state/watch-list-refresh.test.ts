import { describe, expect, it } from "vitest";
import { WATCH_LIST_STALE_AFTER_MS, canApplyRefresh, isWatchListStale } from "@/lib/state/watch-list-refresh";

describe("isWatchListStale", () => {
  const loadedAt = 1_000_000;

  it("is fresh right after loading", () => {
    expect(isWatchListStale(loadedAt, loadedAt + 1000)).toBe(false);
  });

  it("goes stale once the threshold has passed", () => {
    expect(isWatchListStale(loadedAt, loadedAt + WATCH_LIST_STALE_AFTER_MS - 1)).toBe(false);
    expect(isWatchListStale(loadedAt, loadedAt + WATCH_LIST_STALE_AFTER_MS)).toBe(true);
  });
});

describe("canApplyRefresh", () => {
  const fetchStartedAt = 5000;

  it("applies when every write settled before the fetch began", () => {
    expect(canApplyRefresh(fetchStartedAt, { inFlight: 0, lastActivityAt: 4000 })).toBe(true);
  });

  it("applies when there has never been a write", () => {
    expect(canApplyRefresh(fetchStartedAt, { inFlight: 0, lastActivityAt: 0 })).toBe(true);
  });

  it("drops the refresh while a write is still in flight", () => {
    expect(canApplyRefresh(fetchStartedAt, { inFlight: 1, lastActivityAt: 4000 })).toBe(false);
  });

  it("drops the refresh when a write started or settled after the fetch began", () => {
    // e.g. a checkmark tapped mid-fetch whose write has already landed - the
    // fetch's own queries may still have run before it did.
    expect(canApplyRefresh(fetchStartedAt, { inFlight: 0, lastActivityAt: 6000 })).toBe(false);
  });

  it("treats a same-millisecond write as unsafe", () => {
    expect(canApplyRefresh(fetchStartedAt, { inFlight: 0, lastActivityAt: fetchStartedAt })).toBe(false);
  });
});
