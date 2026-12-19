import { describe, expect, it } from "vitest";
import type { Episode, WatchListCard, WatchListSections } from "@/lib/data/types";
import { WATCHED_PAGE_SIZE } from "@/lib/data/watch-list";
import {
  MAX_CACHED_UPCOMING_EPISODES,
  WATCH_LIST_CACHE_MAX_AGE_MS,
  WATCH_LIST_CACHE_VERSION,
  parseWatchList,
  serializeWatchList,
} from "@/lib/state/watch-list-cache";

function episode(id: number, showId = 1): Episode {
  return {
    id,
    showId,
    seasonId: 10,
    seasonNumber: 1,
    episodeNumber: id,
    name: `Episode ${id}`,
    summary: "",
    airdate: "2026-01-01",
    isSpecial: false,
  };
}

function card(showId: number, episodeId: number, upcomingCount = 0, extra: Partial<WatchListCard> = {}): WatchListCard {
  return {
    show: { id: showId, name: `Show ${showId}` },
    episode: episode(episodeId, showId),
    watched: false,
    watchCount: 1,
    upcomingEpisodes: Array.from({ length: upcomingCount }, (_, i) => episode(episodeId + i + 1, showId)),
    badge: null,
    ...extra,
  };
}

function sections(overrides: Partial<WatchListSections> = {}): WatchListSections {
  return {
    watched: [card(1, 1, 0, { watched: true, watchedAt: "2026-01-02T00:00:00Z" })],
    hasMoreWatched: false,
    watchNext: [card(1, 2, 3, { badge: "LATEST" })],
    watchLater: [card(2, 100)],
    notStarted: [card(3, 200, 5)],
    ...overrides,
  };
}

const USER = "user-a";
const NOW = 1_800_000_000_000;

describe("serializeWatchList/parseWatchList", () => {
  it("round-trips sections and rewatch boundaries", () => {
    const original = sections();
    const rewatch = new Map([[3, "2026-01-01T00:00:00Z"]]);
    const parsed = parseWatchList(serializeWatchList(USER, original, rewatch, NOW), USER, NOW + 1000);
    expect(parsed).not.toBeNull();
    expect(parsed!.sections).toEqual(original);
    expect(parsed!.rewatchStartedAtByShow).toEqual(rewatch);
    expect(parsed!.savedAt).toBe(NOW);
  });

  it("trims long episode queues but keeps their order", () => {
    const long = MAX_CACHED_UPCOMING_EPISODES + 25;
    const original = sections({ notStarted: [card(3, 200, long)] });
    const parsed = parseWatchList(serializeWatchList(USER, original, new Map(), NOW), USER, NOW)!;
    const queue = parsed.sections.notStarted[0].upcomingEpisodes;
    expect(queue).toHaveLength(MAX_CACHED_UPCOMING_EPISODES);
    expect(queue.map((e) => e.id)).toEqual(original.notStarted[0].upcomingEpisodes.slice(0, MAX_CACHED_UPCOMING_EPISODES).map((e) => e.id));
  });

  it("keeps only the most recent watched page, and flags that more exist", () => {
    // Oldest-first, so the most recent are at the end.
    const watched = Array.from({ length: WATCHED_PAGE_SIZE + 5 }, (_, i) => card(1, i + 1, 0, { watched: true }));
    const parsed = parseWatchList(serializeWatchList(USER, sections({ watched }), new Map(), NOW), USER, NOW)!;
    expect(parsed.sections.watched.map((c) => c.episode.id)).toEqual(watched.slice(-WATCHED_PAGE_SIZE).map((c) => c.episode.id));
    expect(parsed.sections.hasMoreWatched).toBe(true);
  });

  it("leaves hasMoreWatched alone when nothing was trimmed", () => {
    const parsed = parseWatchList(serializeWatchList(USER, sections(), new Map(), NOW), USER, NOW)!;
    expect(parsed.sections.hasMoreWatched).toBe(false);
  });
});

describe("parseWatchList rejects unusable copies", () => {
  const raw = serializeWatchList(USER, sections(), new Map(), NOW);

  it("missing", () => {
    expect(parseWatchList(null, USER, NOW)).toBeNull();
  });

  it("corrupt JSON", () => {
    expect(parseWatchList("{not json", USER, NOW)).toBeNull();
  });

  it("another account's copy", () => {
    expect(parseWatchList(raw, "user-b", NOW)).toBeNull();
  });

  it("an older format version", () => {
    const old = { ...JSON.parse(raw), version: WATCH_LIST_CACHE_VERSION - 1 };
    expect(parseWatchList(JSON.stringify(old), USER, NOW)).toBeNull();
  });

  it("too old", () => {
    expect(parseWatchList(raw, USER, NOW + WATCH_LIST_CACHE_MAX_AGE_MS)).not.toBeNull();
    expect(parseWatchList(raw, USER, NOW + WATCH_LIST_CACHE_MAX_AGE_MS + 1)).toBeNull();
  });

  it("saved in the future (device clock moved back)", () => {
    expect(parseWatchList(raw, USER, NOW - 1)).toBeNull();
  });

  it("malformed sections", () => {
    const broken = JSON.parse(raw);
    broken.sections.watchNext = [{ show: { id: 1 } }];
    expect(parseWatchList(JSON.stringify(broken), USER, NOW)).toBeNull();
  });
});
