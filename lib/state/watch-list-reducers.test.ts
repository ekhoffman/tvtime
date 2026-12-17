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

// Computed relative to actual test-run time (not a fixed literal) so these
// stay meaningfully "recent" (inside the reducers' activity window) no
// matter when the suite runs, for tests that don't care about the exact
// date - just that it reads as recently active.
function daysAgo(n: number): string {
  return new Date(Date.now() - n * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

function episode(id: number, seasonNumber: number, episodeNumber: number, airdate = daysAgo(1)): Episode {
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

  it("activates a Watch Later card into Watch Next once it's marked watched", () => {
    const e1 = episode(1, 1, 1);
    const e2 = episode(2, 1, 2);
    const sections = { ...emptySections(), watchLater: [card(e1, [e2])] };

    const result = advanceEpisode(sections, "watchLater", 0);

    expect(result.watchLater).toEqual([]);
    expect(result.watchNext).toHaveLength(1);
    expect(result.watchNext[0].episode.id).toBe(2);
  });

  it("shows FINALE as soon as the card advances onto a finale queued behind it", () => {
    const e7 = episode(7, 1, 7);
    const e8 = { ...episode(8, 1, 8), finale: "season" as const };
    const sections = { ...emptySections(), watchNext: [card(e7, [e8])] };

    const result = advanceEpisode(sections, "watchNext", 0);

    expect(result.watchNext[0].badge).toBe("FINALE");
  });

  it("shows the series-finale badge when advancing onto a series finale", () => {
    const e7 = episode(7, 1, 7);
    const e8 = { ...episode(8, 1, 8), finale: "series" as const };
    const sections = { ...emptySections(), watchNext: [card(e7, [e8])] };

    const result = advanceEpisode(sections, "watchNext", 0);

    expect(result.watchNext[0].badge).toBe("SERIES_FINALE");
  });

  it("just drops a fully-caught-up Watch Later card rather than moving an empty one", () => {
    const e1 = episode(1, 1, 1);
    const sections = { ...emptySections(), watchLater: [card(e1)] };

    const result = advanceEpisode(sections, "watchLater", 0);

    expect(result.watchLater).toEqual([]);
    expect(result.watchNext).toEqual([]);
  });
});

describe("unwatchEpisode", () => {
  it("rewinds the live card's frontier back to the unwatched entry", () => {
    const e1 = episode(1, 1, 1, daysAgo(8));
    const e2 = episode(2, 1, 2, daysAgo(1));
    const watchedEntry = { ...card(e1), watched: true };
    // A second watched entry for the show survives the unwatch below, so
    // this isn't the "zero watch history left -> Not Started" case (see the
    // dedicated test for that) - it's testing the rewind mechanics of an
    // otherwise still-active show.
    const otherWatched = { ...card(episode(4, 1, 4, daysAgo(1))), watched: true, watchedAt: daysAgo(1) };
    const liveCard = card(e2);
    const sections = { ...emptySections(), watched: [watchedEntry, otherWatched], watchNext: [liveCard] };

    const result = unwatchEpisode(sections, 0);

    expect(result.watched).toEqual([otherWatched]);
    expect(result.watchNext[0].episode.id).toBe(1);
    expect(result.watchNext[0].upcomingEpisodes.map((e) => e.id)).toEqual([2]);
  });

  it("requeues an out-of-order watch without disturbing the still-unwatched frontier", () => {
    const frontier = episode(1, 1, 1, daysAgo(15));
    const outOfOrder = episode(3, 1, 3, daysAgo(1));
    const watchedEntry = { ...card(outOfOrder), watched: true };
    // Same reasoning as the rewind test above - a second watched entry keeps
    // this out of the zero-watch-history path.
    const otherWatched = { ...card(episode(4, 1, 4, daysAgo(1))), watched: true, watchedAt: daysAgo(1) };
    const liveCard = card(frontier);
    const sections = { ...emptySections(), watched: [watchedEntry, otherWatched], watchNext: [liveCard] };

    const result = unwatchEpisode(sections, 0);

    expect(result.watchNext[0].episode.id).toBe(1); // frontier untouched
    expect(result.watchNext[0].upcomingEpisodes.map((e) => e.id)).toEqual([3]);
  });

  it("restores the NEW badge when the unwatched entry is ahead of watch history but isn't episode 1", () => {
    // A season 2 episode already watched, then a season 3 episode 2 (the
    // premiere, episode 1, was skipped) watched and immediately unwatched -
    // the restored card should get its NEW badge back rather than staying
    // null until the next full reload. Not episode 1, so PREMIERE shouldn't
    // apply here - that's covered separately below.
    const s2 = episode(1, 2, 1, daysAgo(200));
    const s3e2 = episode(2, 3, 2, daysAgo(8));
    const alreadyWatched = { ...card(s2), watched: true };
    const justUnwatched = { ...card(s3e2), watched: true };
    const liveCard = card(episode(3, 3, 3, daysAgo(1))); // next queued episode, now stale
    const sections = { ...emptySections(), watched: [alreadyWatched, justUnwatched], watchNext: [liveCard] };

    const result = unwatchEpisode(sections, 1);

    expect(result.watchNext[0].episode.id).toBe(2);
    expect(result.watchNext[0].badge).toBe("NEW");
  });

  it("awards a PREMIERE badge instead of NEW when the restored entry is episode 1 of its season", () => {
    // Same season-premiere setup as above, but since s3Premiere is literally
    // episode 1, it should win the more specific PREMIERE badge rather than
    // the season-number-based NEW fallback.
    const s2 = episode(1, 2, 1, daysAgo(200));
    const s3Premiere = episode(2, 3, 1, daysAgo(8));
    const alreadyWatched = { ...card(s2), watched: true };
    const justUnwatched = { ...card(s3Premiere), watched: true };
    const liveCard = card(episode(3, 3, 2, daysAgo(1)));
    const sections = { ...emptySections(), watched: [alreadyWatched, justUnwatched], watchNext: [liveCard] };

    const result = unwatchEpisode(sections, 1);

    expect(result.watchNext[0].badge).toBe("PREMIERE");
  });

  it("restores FINALE over PREMIERE when the unwatched entry is a one-episode season's finale", () => {
    const s2 = episode(1, 2, 1, daysAgo(200));
    const s3Only = { ...episode(2, 3, 1, daysAgo(8)), finale: "season" as const };
    const alreadyWatched = { ...card(s2), watched: true, watchedAt: daysAgo(1) };
    const justUnwatched = { ...card(s3Only), watched: true };
    const sections = { ...emptySections(), watched: [alreadyWatched, justUnwatched] };

    const result = unwatchEpisode(sections, 1);

    expect(result.watchNext[0].episode.id).toBe(2);
    expect(result.watchNext[0].badge).toBe("FINALE");
  });

  it("awards a PREMIERE badge for episode 1 even when it isn't ahead of the show's watch history", () => {
    // Restoring season 1 episode 1 while a later season is already watched -
    // not "ahead" by the NEW badge's season-number rule, but still episode 1,
    // so PREMIERE should still apply.
    const s2 = episode(1, 2, 1, daysAgo(200));
    const s1Premiere = episode(2, 1, 1, daysAgo(8));
    const alreadyWatched = { ...card(s2), watched: true };
    const justUnwatched = { ...card(s1Premiere), watched: true };
    const liveCard = card(episode(3, 1, 2, daysAgo(1)));
    const sections = { ...emptySections(), watched: [alreadyWatched, justUnwatched], watchNext: [liveCard] };

    const result = unwatchEpisode(sections, 1);

    expect(result.watchNext[0].badge).toBe("PREMIERE");
  });

  it("doesn't award a NEW badge when the unwatched entry isn't ahead of watch history", () => {
    const s2e1 = episode(1, 2, 1, daysAgo(15));
    const s2e2 = episode(2, 2, 2, daysAgo(8));
    const alreadyWatched = { ...card(s2e1), watched: true };
    const justUnwatched = { ...card(s2e2), watched: true };
    const liveCard = card(episode(3, 2, 3, daysAgo(1)));
    const sections = { ...emptySections(), watched: [alreadyWatched, justUnwatched], watchNext: [liveCard] };

    const result = unwatchEpisode(sections, 1);

    expect(result.watchNext[0].badge).toBeNull();
  });

  it("demotes a Watch Next card to Watch Later when unwatching leaves it with no recent activity", () => {
    // A second, older watched entry for the same show survives the removal
    // (so this isn't the "zero watch history -> Not Started" case), but it's
    // just as stale as the one being unwatched - nothing left to keep the
    // show "active", so it should drop to Watch Later rather than staying in
    // Watch Next or landing in Not Started.
    const oldDate = new Date(Date.now() - 200 * 24 * 60 * 60 * 1000).toISOString();
    const stale = episode(1, 1, 1, daysAgo(200));
    const watchedEntry = { ...card(stale), watched: true, watchedAt: oldDate };
    const otherOldWatched = { ...card(episode(99, 1, 99, daysAgo(200))), watched: true, watchedAt: oldDate };
    const liveCard = card(episode(2, 1, 2, daysAgo(200)));
    const sections = { ...emptySections(), watched: [watchedEntry, otherOldWatched], watchNext: [liveCard] };

    const result = unwatchEpisode(sections, 0);

    expect(result.watchNext).toEqual([]);
    expect(result.notStarted).toEqual([]);
    expect(result.watchLater).toHaveLength(1);
    expect(result.watchLater[0].episode.id).toBe(1);
  });

  it("keeps a Watch Next card active when another recent watch remains for the show", () => {
    // The unwatched entry itself is old, but a different, more recent watch
    // of the same show survives the removal - that alone should be enough
    // to keep it active, regardless of this particular episode's own age.
    const stale = episode(1, 1, 1, daysAgo(200));
    const recentWatch = episode(2, 1, 2, daysAgo(200));
    const staleEntry = { ...card(stale), watched: true, watchedAt: new Date(Date.now() - 200 * 24 * 60 * 60 * 1000).toISOString() };
    const recentEntry = { ...card(recentWatch), watched: true, watchedAt: daysAgo(1) };
    const liveCard = card(episode(3, 1, 3, daysAgo(200)));
    const sections = { ...emptySections(), watched: [staleEntry, recentEntry], watchNext: [liveCard] };

    const result = unwatchEpisode(sections, 0);

    expect(result.watchNext).toHaveLength(1);
    expect(result.watchNext[0].episode.id).toBe(1);
    expect(result.watchLater).toEqual([]);
  });

  it("restores a fresh notStarted card (not watchNext) when unwatching leaves zero watch history for the show", () => {
    // No live card anywhere, and this was the show's only watched episode -
    // per getWatchListSections' own rule, a show with zero watch history is
    // Not Started, not Watch Next/Watch Later.
    const e1 = episode(1, 1, 1);
    const watchedEntry = { ...card(e1), watched: true };
    const sections = { ...emptySections(), watched: [watchedEntry] };

    const result = unwatchEpisode(sections, 0);

    expect(result.watched).toEqual([]);
    expect(result.watchNext).toEqual([]);
    expect(result.watchLater).toEqual([]);
    expect(result.notStarted).toHaveLength(1);
    expect(result.notStarted[0].episode.id).toBe(1);
    expect(result.notStarted[0].watched).toBe(false);
    expect(result.notStarted[0].badge).toBeNull();
  });

  it("reclassifies a live Watch Next card to Not Started when its last watched episode is unwatched", () => {
    // The exact bug this covers: mark an episode watched via "Start
    // Watching" (creating a live card), then unmark every watched episode
    // for the show - the card should land in Not Started, not get stuck in
    // Watch Next/Watch Later until the next reload fixes it.
    const e1 = episode(1, 1, 1);
    const watchedEntry = { ...card(e1), watched: true };
    const liveCard = card(episode(2, 1, 2));
    const sections = { ...emptySections(), watched: [watchedEntry], watchNext: [liveCard] };

    const result = unwatchEpisode(sections, 0);

    expect(result.watched).toEqual([]);
    expect(result.watchNext).toEqual([]);
    expect(result.watchLater).toEqual([]);
    expect(result.notStarted).toHaveLength(1);
    expect(result.notStarted[0].episode.id).toBe(1);
    expect(result.notStarted[0].upcomingEpisodes.map((e) => e.id)).toEqual([2]);
  });

  it("ignores pre-rewatch watch history when computing the target section, dropping to Not Started", () => {
    // Both remaining watched entries predate the show's rewatch boundary -
    // they're permanent history (per the Watched section's own rule), but
    // shouldn't count as "recent activity" for this cycle, so the card
    // should read as having zero watch history this cycle and land in Not
    // Started, not Watch Next/Watch Later.
    const e1 = episode(1, 1, 1, daysAgo(200));
    const e2 = episode(2, 1, 2, daysAgo(1));
    const preRewatch1 = { ...card(e1), watched: true, watchedAt: daysAgo(200) };
    const preRewatch2 = { ...card(e2), watched: true, watchedAt: daysAgo(1) };
    const liveCard = card(episode(3, 1, 3, daysAgo(1)));
    const sections = { ...emptySections(), watched: [preRewatch1, preRewatch2], watchNext: [liveCard] };
    const rewatchStartedAt = new Date().toISOString(); // rewatch just started, after both entries

    const result = unwatchEpisode(sections, 1, rewatchStartedAt);

    expect(result.watchNext).toEqual([]);
    expect(result.watchLater).toEqual([]);
    expect(result.notStarted).toHaveLength(1);
    expect(result.notStarted[0].episode.id).toBe(2);
  });

  it("still counts a watch from on/after the rewatch boundary toward the target section", () => {
    // No live card exists for the show yet, and there's a second, more
    // recent watched entry that's from on/after the rewatch boundary - that
    // alone should be enough to restore the unwatched entry into Watch Next
    // (not Not Started), same as the boundary-agnostic "keeps active" case
    // above, just with pre-boundary history also present and correctly
    // ignored.
    const oldEpisode = episode(1, 1, 1, daysAgo(200));
    const recentEpisode = episode(2, 1, 2, daysAgo(1));
    const preRewatch = { ...card(oldEpisode), watched: true, watchedAt: daysAgo(200) };
    const postRewatch = { ...card(recentEpisode), watched: true, watchedAt: daysAgo(1) };
    const sections = { ...emptySections(), watched: [preRewatch, postRewatch] };
    const rewatchStartedAt = daysAgo(5); // after preRewatch's watchedAt, before postRewatch's

    const result = unwatchEpisode(sections, 0, rewatchStartedAt);

    expect(result.watchNext).toHaveLength(1);
    expect(result.watchNext[0].episode.id).toBe(1);
    expect(result.watchLater).toEqual([]);
    expect(result.notStarted).toEqual([]);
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
    // A season 2 watch survives the unwatch below (only {1, 2} - season 1's
    // episodes - are targeted), so this isn't the "zero watch history left
    // -> Not Started" case (see the dedicated test for that below) - it's
    // testing the queue-merge behavior of an otherwise still-active show.
    const otherSeasonWatched = { ...card(episode(4, 2, 1)), watched: true };
    const watchedEntries = [{ ...card(e1), watched: true }, { ...card(e2), watched: true }, otherSeasonWatched];
    const liveCard = card(e3);
    const sections = { ...emptySections(), watched: watchedEntries, watchNext: [liveCard] };

    const result = unwatchSeasonInSections(sections, 1, new Set([1, 2]));

    expect(result.watched).toEqual([otherSeasonWatched]);
    expect(result.watchNext[0].episode.id).toBe(3);
    expect(result.watchNext[0].upcomingEpisodes.map((e) => e.id)).toEqual([1, 2]);
  });

  it("restores a fresh notStarted card (not watchNext) when no live card exists and no watch history remains", () => {
    const e1 = episode(1, 1, 1);
    const e2 = episode(2, 1, 2);
    const watchedEntries = [{ ...card(e1), watched: true }, { ...card(e2), watched: true }];
    const sections = { ...emptySections(), watched: watchedEntries };

    const result = unwatchSeasonInSections(sections, 1, new Set([1, 2]));

    expect(result.watchNext).toEqual([]);
    expect(result.notStarted).toHaveLength(1);
    expect(result.notStarted[0].episode.id).toBe(1);
    expect(result.notStarted[0].upcomingEpisodes.map((e) => e.id)).toEqual([2]);
  });

  it("reclassifies a live Watch Next card to Not Started when the whole season being unwatched empties its watch history", () => {
    const e1 = episode(1, 1, 1);
    const e2 = episode(2, 1, 2);
    const watchedEntries = [{ ...card(e1), watched: true }, { ...card(e2), watched: true }];
    const liveCard = card(episode(3, 1, 3));
    const sections = { ...emptySections(), watched: watchedEntries, watchNext: [liveCard] };

    const result = unwatchSeasonInSections(sections, 1, new Set([1, 2]));

    expect(result.watchNext).toEqual([]);
    expect(result.notStarted).toHaveLength(1);
    expect(result.notStarted[0].episode.id).toBe(3);
    expect(result.notStarted[0].upcomingEpisodes.map((e) => e.id)).toEqual([1, 2]);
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
