import { describe, expect, it } from "vitest";
import {
  addToNotStartedAndMarkWatchedSection,
  addToNotStartedSection,
  advanceEpisode,
  markQueuedEpisodeWatched,
  markSeasonWatchedInSections,
  relocateFromNotStarted,
  removeShowFromActiveSections,
  unwatchEpisode,
  unwatchSeasonInSections,
} from "@/lib/state/watch-list-reducers";
import type { Episode, ShowSummary, WatchListCard, WatchListSections } from "@/lib/data/types";

const show: ShowSummary = { id: 1, name: "Show" };

function episode(id: number, seasonNumber: number, episodeNumber: number, airdate = "2026-01-01"): Episode {
  return { id, showId: 1, seasonId: 1, seasonNumber, episodeNumber, name: `Episode ${id}`, summary: "", airdate, isSpecial: false };
}

function card(episodeArg: Episode, upcomingEpisodes: Episode[] = []): WatchListCard {
  return { show, episode: episodeArg, watched: false, watchCount: 1, upcomingEpisodes, badge: null };
}

function emptySections(): WatchListSections {
  return { watched: [], hasMoreWatched: false, watchNext: [], watchLater: [], notStarted: [] };
}

describe("advanceEpisode", () => {
  it("replaces the card in place with the next queued episode", () => {
    const e1 = episode(1, 1, 1);
    const e2 = episode(2, 1, 2);
    const sections = { ...emptySections(), watchNext: [card(e1, [e2])] };

    const result = advanceEpisode(sections, "watchNext", 0);

    expect(result.watchNext).toHaveLength(1);
    expect(result.watchNext[0].episode.id).toBe(2);
    expect(result.watchNext[0].upcomingEpisodes).toEqual([]);
    expect(result.watched).toHaveLength(1);
    expect(result.watched[0].episode.id).toBe(1);
    expect(result.watched[0].watched).toBe(true);
  });

  it("removes the card when the queue is exhausted", () => {
    const e1 = episode(1, 1, 1);
    const sections = { ...emptySections(), watchNext: [card(e1)] };

    const result = advanceEpisode(sections, "watchNext", 0);

    expect(result.watchNext).toEqual([]);
    expect(result.watched).toHaveLength(1);
  });

  it("relocates a notStarted card to watchNext instead of leaving it misfiled", () => {
    const e1 = episode(1, 1, 1);
    const e2 = episode(2, 1, 2);
    const sections = { ...emptySections(), notStarted: [card(e1, [e2])] };

    const result = advanceEpisode(sections, "notStarted", 0);

    expect(result.notStarted).toEqual([]);
    expect(result.watchNext).toHaveLength(1);
    expect(result.watchNext[0].episode.id).toBe(2);
    expect(result.watched).toHaveLength(1);
  });

  it("drops a fully-caught-up notStarted show rather than leaving an empty card", () => {
    const e1 = episode(1, 1, 1);
    const sections = { ...emptySections(), notStarted: [card(e1)] };

    const result = advanceEpisode(sections, "notStarted", 0);

    expect(result.notStarted).toEqual([]);
    expect(result.watchNext).toEqual([]);
    expect(result.watched).toHaveLength(1);
  });

  it("clears the badge on the archived watched entry", () => {
    const e1 = episode(1, 1, 1);
    const withBadge: WatchListCard = { ...card(e1), badge: "NEW" };
    const sections = { ...emptySections(), watchNext: [withBadge] };

    const result = advanceEpisode(sections, "watchNext", 0);

    expect(result.watched[0].badge).toBeNull();
  });
});

describe("unwatchEpisode", () => {
  it("rewinds the live card's frontier back to the unwatched entry", () => {
    const e1 = episode(1, 1, 1, "2026-01-01");
    const e2 = episode(2, 1, 2, "2026-01-08");
    const watchedEntry = { ...card(e1), watched: true };
    const liveCard = card(e2);
    const sections = { ...emptySections(), watched: [watchedEntry], watchNext: [liveCard] };

    const result = unwatchEpisode(sections, 0);

    expect(result.watched).toEqual([]);
    expect(result.watchNext[0].episode.id).toBe(1);
    expect(result.watchNext[0].upcomingEpisodes.map((e) => e.id)).toEqual([2]);
  });

  it("requeues an out-of-order watch without disturbing the still-unwatched frontier", () => {
    const frontier = episode(1, 1, 1, "2026-01-01");
    const outOfOrder = episode(3, 1, 3, "2026-01-15");
    const watchedEntry = { ...card(outOfOrder), watched: true };
    const liveCard = card(frontier);
    const sections = { ...emptySections(), watched: [watchedEntry], watchNext: [liveCard] };

    const result = unwatchEpisode(sections, 0);

    expect(result.watchNext[0].episode.id).toBe(1); // frontier untouched
    expect(result.watchNext[0].upcomingEpisodes.map((e) => e.id)).toEqual([3]);
  });

  it("restores a fresh watchNext card when no live card exists for the show", () => {
    const e1 = episode(1, 1, 1);
    const watchedEntry = { ...card(e1), watched: true };
    const sections = { ...emptySections(), watched: [watchedEntry] };

    const result = unwatchEpisode(sections, 0);

    expect(result.watched).toEqual([]);
    expect(result.watchNext).toHaveLength(1);
    expect(result.watchNext[0].episode.id).toBe(1);
    expect(result.watchNext[0].watched).toBe(false);
  });
});

describe("markQueuedEpisodeWatched", () => {
  it("shrinks the queue without advancing the card's current episode", () => {
    const current = episode(1, 1, 1);
    const queued = episode(2, 1, 2);
    const sections = { ...emptySections(), watchNext: [card(current, [queued])] };

    const result = markQueuedEpisodeWatched(sections, { section: "watchNext", cardIndex: 0, queueIndex: 0 });

    expect(result.watchNext[0].episode.id).toBe(1); // still current
    expect(result.watchNext[0].upcomingEpisodes).toEqual([]);
    expect(result.watched).toHaveLength(1);
    expect(result.watched[0].episode.id).toBe(2);
  });

  it("relocates the updated card out of notStarted", () => {
    const current = episode(1, 1, 1);
    const queued = episode(2, 1, 2);
    const sections = { ...emptySections(), notStarted: [card(current, [queued])] };

    const result = markQueuedEpisodeWatched(sections, { section: "notStarted", cardIndex: 0, queueIndex: 0 });

    expect(result.notStarted).toEqual([]);
    expect(result.watchNext).toHaveLength(1);
    expect(result.watchNext[0].episode.id).toBe(1);
    expect(result.watchNext[0].upcomingEpisodes).toEqual([]);
  });
});

describe("markSeasonWatchedInSections", () => {
  it("archives the current episode plus every queued episode in the season", () => {
    const e1 = episode(1, 1, 1);
    const e2 = episode(2, 1, 2);
    const e3 = episode(3, 2, 1); // next season, outside the set
    const sections = { ...emptySections(), watchNext: [card(e1, [e2, e3])] };

    const result = markSeasonWatchedInSections(sections, 1, new Set([1, 2]));

    expect(result.watched.map((c) => c.episode.id)).toEqual([1, 2]);
    expect(result.watchNext[0].episode.id).toBe(3); // stops at the season boundary
    expect(result.watchNext[0].upcomingEpisodes).toEqual([]);
  });

  it("is a no-op when the card's current episode isn't in the given season", () => {
    const e1 = episode(1, 2, 1);
    const sections = { ...emptySections(), watchNext: [card(e1)] };

    const result = markSeasonWatchedInSections(sections, 1, new Set([99]));

    expect(result).toEqual(sections);
  });

  it("relocates out of notStarted when the whole queue is consumed", () => {
    const e1 = episode(1, 1, 1);
    const e2 = episode(2, 1, 2);
    const sections = { ...emptySections(), notStarted: [card(e1, [e2])] };

    const result = markSeasonWatchedInSections(sections, 1, new Set([1, 2]));

    expect(result.notStarted).toEqual([]);
    expect(result.watchNext).toEqual([]);
    expect(result.watched.map((c) => c.episode.id)).toEqual([1, 2]);
  });
});

describe("unwatchSeasonInSections", () => {
  it("merges restored episodes back into an existing live card's queue in order", () => {
    const e1 = episode(1, 1, 1);
    const e2 = episode(2, 1, 2);
    const e3 = episode(3, 1, 3);
    const watchedEntries = [{ ...card(e1), watched: true }, { ...card(e2), watched: true }];
    const liveCard = card(e3);
    const sections = { ...emptySections(), watched: watchedEntries, watchNext: [liveCard] };

    const result = unwatchSeasonInSections(sections, 1, new Set([1, 2]));

    expect(result.watched).toEqual([]);
    expect(result.watchNext[0].episode.id).toBe(3);
    expect(result.watchNext[0].upcomingEpisodes.map((e) => e.id)).toEqual([1, 2]);
  });

  it("restores a fresh card when no live card exists for the show", () => {
    const e1 = episode(1, 1, 1);
    const e2 = episode(2, 1, 2);
    const watchedEntries = [{ ...card(e1), watched: true }, { ...card(e2), watched: true }];
    const sections = { ...emptySections(), watched: watchedEntries };

    const result = unwatchSeasonInSections(sections, 1, new Set([1, 2]));

    expect(result.watchNext).toHaveLength(1);
    expect(result.watchNext[0].episode.id).toBe(1);
    expect(result.watchNext[0].upcomingEpisodes.map((e) => e.id)).toEqual([2]);
  });

  it("is a no-op when nothing in the season is currently watched", () => {
    const sections = emptySections();
    const result = unwatchSeasonInSections(sections, 1, new Set([1, 2]));
    expect(result).toEqual(sections);
  });
});

describe("removeShowFromActiveSections", () => {
  it("removes the show's card from every live section but leaves watched history intact", () => {
    const e1 = episode(1, 1, 1);
    const watchedEntry = { ...card(e1), watched: true };
    const sections = { ...emptySections(), watched: [watchedEntry], watchNext: [card(episode(2, 1, 2))] };

    const result = removeShowFromActiveSections(sections, 1);

    expect(result.watchNext).toEqual([]);
    expect(result.watched).toEqual([watchedEntry]);
  });
});

describe("addToNotStartedSection", () => {
  it("prepends a new card to notStarted", () => {
    const existing = card(episode(1, 1, 1));
    const sections = { ...emptySections(), notStarted: [existing] };
    const newEpisode = episode(2, 1, 1);

    const result = addToNotStartedSection(sections, { id: 2, name: "New Show" }, newEpisode, []);

    expect(result.notStarted).toHaveLength(2);
    expect(result.notStarted[0].show.id).toBe(2);
    expect(result.notStarted[1]).toBe(existing);
  });
});

describe("addToNotStartedAndMarkWatchedSection", () => {
  it("tracks the show and immediately archives the resume episode when it's the one watched", () => {
    const pilot = episode(1, 1, 1);
    const upcoming = [episode(2, 1, 2), episode(3, 1, 3)];
    const newShow = { id: 2, name: "New Show" };

    const result = addToNotStartedAndMarkWatchedSection(emptySections(), newShow, pilot, upcoming, pilot.id);

    expect(result.notStarted).toEqual([]);
    expect(result.watched.map((c) => c.episode.id)).toEqual([1]);
    expect(result.watchNext).toHaveLength(1);
    expect(result.watchNext[0].episode.id).toBe(2);
    expect(result.watchNext[0].upcomingEpisodes.map((e) => e.id)).toEqual([3]);
  });

  it("tracks the show and leaves the resume episode current when a later queued one is watched instead", () => {
    const pilot = episode(1, 1, 1);
    const upcoming = [episode(2, 1, 2), episode(3, 1, 3)];
    const newShow = { id: 2, name: "New Show" };

    const result = addToNotStartedAndMarkWatchedSection(emptySections(), newShow, pilot, upcoming, 3);

    expect(result.notStarted).toEqual([]);
    expect(result.watched.map((c) => c.episode.id)).toEqual([3]);
    expect(result.watchNext).toHaveLength(1);
    expect(result.watchNext[0].episode.id).toBe(1); // still the resume point, untouched
    expect(result.watchNext[0].upcomingEpisodes.map((e) => e.id)).toEqual([2]);
  });

  it("tracks the show with a fresh notStarted card if nothing is left unwatched to resume", () => {
    const pilot = episode(1, 1, 1);
    const newShow = { id: 2, name: "New Show" };

    const result = addToNotStartedAndMarkWatchedSection(emptySections(), newShow, pilot, [], pilot.id);

    expect(result.notStarted).toEqual([]);
    expect(result.watchNext).toEqual([]);
    expect(result.watched.map((c) => c.episode.id)).toEqual([1]);
  });
});

describe("relocateFromNotStarted", () => {
  it("removes the given index from notStarted and prepends the replacement to watchNext", () => {
    const e1 = episode(1, 1, 1);
    const sections = { ...emptySections(), notStarted: [card(e1)] };
    const replacement = card(episode(2, 1, 2));

    const result = relocateFromNotStarted(sections, 0, replacement);

    expect(result.notStarted).toEqual([]);
    expect(result.watchNext).toEqual([replacement]);
  });

  it("just removes the index when there's no replacement card", () => {
    const e1 = episode(1, 1, 1);
    const sections = { ...emptySections(), notStarted: [card(e1)] };

    const result = relocateFromNotStarted(sections, 0, null);

    expect(result.notStarted).toEqual([]);
    expect(result.watchNext).toEqual([]);
  });
});
