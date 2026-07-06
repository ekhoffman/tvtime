import type { Episode, ShowSummary, WatchListCard, WatchListSections } from "@/lib/data/types";
import { createClient } from "@/lib/supabase/server";

const DEFAULT_WATCHED_SECTION_DAYS = 60;
export const WATCHED_PAGE_SIZE = 10;
// Matches this Supabase project's "Max Rows" API setting (raised from the
// 1000 default) - at that default, a heavily-tracked account's episode/
// watched_episode history needed 10-20+ paginated requests per Watch List
// load (each is fired in parallel below, but that's still 10-20+ round
// trips), which is what was actually behind multi-second load times, not
// missing indexes or slow aggregation. Raising both sides of this cap
// together collapses the common case back to one request per table; the
// pagination loop below still kicks in automatically if a table ever grows
// past this, so nothing breaks if it does.
const FETCH_PAGE_SIZE = 10000;
// How long a season/series premiere gets top billing in Watch Next before
// falling back to normal most-recently-watched ordering.
const PREMIERE_SPOTLIGHT_DAYS = 21;

// episodeNumber is only ever null for specials, which never reach this
// function - they're filtered out before episodesByShow is built below.
function compareEpisodeOrder(a: Episode, b: Episode): number {
  return a.seasonNumber - b.seasonNumber || (a.episodeNumber ?? 0) - (b.episodeNumber ?? 0);
}

// A watched-episode-count needed to treat an unwatched stretch as a
// deliberate skip (e.g. filler episodes of a procedural) rather than just
// "haven't gotten there yet" - one watched episode past a gap could still be
// someone dipping ahead to a favorite episode, but two or more in a row is
// good evidence the gap itself was intentionally passed over.
const SKIP_CONFIRMATION_STREAK = 2;

// Finds episodes that sit in an unwatched stretch the user has since watched
// past (aired episode order, watched at least SKIP_CONFIRMATION_STREAK times
// in a row immediately after the stretch) - these are treated as
// intentionally skipped, not as the show's pending "next episode", so they
// don't drag Watch Next's frontier back into a backlog the user has already
// moved on from.
function computeSkippedEpisodeIds(airedEpisodes: Episode[], watchedByEpisodeId: Map<number, unknown>): Set<number> {
  const skipped = new Set<number>();
  let i = 0;
  while (i < airedEpisodes.length) {
    if (watchedByEpisodeId.has(airedEpisodes[i].id)) {
      i++;
      continue;
    }
    const gapStart = i;
    while (i < airedEpisodes.length && !watchedByEpisodeId.has(airedEpisodes[i].id)) i++;
    const gapEnd = i;

    let followingWatchedStreak = 0;
    while (i < airedEpisodes.length && watchedByEpisodeId.has(airedEpisodes[i].id)) {
      followingWatchedStreak++;
      i++;
    }
    if (followingWatchedStreak >= SKIP_CONFIRMATION_STREAK) {
      for (let m = gapStart; m < gapEnd; m++) skipped.add(airedEpisodes[m].id);
    }
  }
  return skipped;
}

// Supabase/PostgREST caps a single response at some max-rows setting (1000
// by default, configurable per-project) regardless of how large a range is
// requested. A user with hundreds of tracked shows easily has tens of
// thousands of episode/watched_episode rows, so a plain .select() here
// silently drops everything past the first page - real bug found via a show
// (Taskmaster, 193 episodes across 22 seasons) that vanished from every
// Watch List section because its episodes happened to sort past that cutoff.
// Pages the query out instead.
async function fetchAllRows<T>(
  // `withCount` is only true for the first call - an exact COUNT(*) is
  // real work for Postgres, and requesting it on every one of what can be
  // dozens of page requests (rather than once, just to learn the total)
  // was itself the cause of a ~40s Watch List load once real data-sized
  // queries started happening here.
  buildQuery: (from: number, to: number, withCount: boolean) => PromiseLike<{ data: T[] | null; count: number | null; error: { message: string } | null }>,
): Promise<T[]> {
  const first = await buildQuery(0, FETCH_PAGE_SIZE - 1, true);
  if (first.error) throw new Error(first.error.message);
  const rows = [...(first.data ?? [])];
  const total = first.count ?? rows.length;
  if (total <= rows.length || rows.length === 0) return rows;

  // The server's actual per-request row cap can be lower than FETCH_PAGE_SIZE
  // (e.g. Supabase's project-level "Max Rows" setting isn't raised to match
  // it) - pace subsequent ranges by however many rows the first request
  // actually returned, not by what was asked for. Silently trusting the
  // requested size here previously meant a mismatch would skip whole swaths
  // of rows: request 0-9999, get back only 1000, then wrongly start the next
  // range at 10000 - permanently losing rows 1000-9999 with no error.
  const actualPageSize = rows.length;
  const ranges: [number, number][] = [];
  for (let start = actualPageSize; start < total; start += actualPageSize) {
    ranges.push([start, Math.min(start + actualPageSize, total) - 1]);
  }
  const rest = await Promise.all(ranges.map(([from, to]) => buildQuery(from, to, false)));
  for (const page of rest) {
    if (page.error) throw new Error(page.error.message);
    rows.push(...(page.data ?? []));
  }
  return rows;
}

export function toShowSummary(show: {
  id: number;
  name: string;
  poster_url: string | null;
  network: string | null;
  premiered: string | null;
}): ShowSummary {
  return {
    id: show.id,
    name: show.name,
    posterUrl: show.poster_url ?? undefined,
    network: show.network ?? undefined,
    year: show.premiered ? show.premiered.slice(0, 4) : undefined,
  };
}

// Real Supabase-backed implementation of PRD §5.1's section rules: Watched
// (every watched episode, most recent first), Watch Next (actively-watching
// shows - a watched episode within `watched_section_days` - ordered by that
// recency), Watch Later (same shape, outside the recency window), Not
// Started (tracked, zero watched episodes). A show contributes its watched
// history to Watched regardless, plus at most one live card representing its
// next unwatched episode - shows with no unwatched episode left in our
// cached catalog (fully caught up) get no live card, matching the mock
// reducers' behavior in WatchListStore.tsx.
export async function getWatchListSections(): Promise<WatchListSections> {
  const empty: WatchListSections = { watched: [], hasMoreWatched: false, watchNext: [], watchLater: [], notStarted: [] };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return empty;

  const [{ data: settings }, { data: tracked }] = await Promise.all([
    supabase.from("user_settings").select("watched_section_days").eq("user_id", user.id).maybeSingle(),
    supabase.from("tracked_shows").select("show_id, added_at").eq("user_id", user.id).is("removed_at", null),
  ]);
  const watchedSectionDays = settings?.watched_section_days ?? DEFAULT_WATCHED_SECTION_DAYS;

  if (!tracked || tracked.length === 0) return empty;

  const showIds = tracked.map((t) => t.show_id);
  const addedAtByShow = new Map(tracked.map((t) => [t.show_id, t.added_at]));

  const [{ data: showRows }, episodeRows, watchedRows] = await Promise.all([
    supabase.from("shows").select("id, name, poster_url, network, premiered, status").in("id", showIds),
    fetchAllRows((from, to, withCount) =>
      supabase
        .from("episodes")
        .select("*", withCount ? { count: "exact" } : undefined)
        .in("show_id", showIds)
        .order("id")
        .range(from, to),
    ),
    // Every watched row for the user, not filtered to this batch of episode
    // ids - avoids building a potentially enormous .in() filter (thousands
    // of ids serialized into the URL) on top of the same pagination need.
    fetchAllRows((from, to, withCount) =>
      supabase
        .from("watched_episodes")
        .select("episode_id, watched_at, watch_count", withCount ? { count: "exact" } : undefined)
        .eq("user_id", user.id)
        .order("episode_id")
        .range(from, to),
    ),
  ]);

  const watchedByEpisodeId = new Map(watchedRows.map((w) => [w.episode_id, w]));
  const showById = new Map((showRows ?? []).map((s) => [s.id, s]));
  const episodesByShow = new Map<number, Episode[]>();
  for (const e of episodeRows) {
    // Specials never enter the Watch List at all - not as a live/queued
    // card, and not in the Watched section's history either - per the
    // "specials don't disrupt the watch list" requirement.
    if (e.type !== "regular") continue;
    const episode: Episode = {
      id: e.id,
      showId: e.show_id,
      seasonId: e.season_id,
      seasonNumber: e.season_number,
      episodeNumber: e.episode_number,
      name: e.name,
      summary: e.summary ?? "",
      airdate: e.airdate ?? "",
      imageUrl: e.image_url ?? undefined,
      isSpecial: false,
    };
    const list = episodesByShow.get(e.show_id) ?? [];
    list.push(episode);
    episodesByShow.set(e.show_id, list);
  }

  const sections: WatchListSections = { watched: [], hasMoreWatched: false, watchNext: [], watchLater: [], notStarted: [] };
  const watchedAtByEpisodeId = new Map(watchedRows.map((w) => [w.episode_id, w.watched_at]));
  type LiveCardEntry = { card: WatchListCard; lastWatchedAt: number; isRecentPremiere: boolean; airedAt: number };
  const activeCards: LiveCardEntry[] = [];
  const laterCards: LiveCardEntry[] = [];
  const now = Date.now();
  const today = new Date().toISOString().slice(0, 10);
  const recencyWindowMs = watchedSectionDays * 24 * 60 * 60 * 1000;
  const premiereSpotlightWindowMs = PREMIERE_SPOTLIGHT_DAYS * 24 * 60 * 60 * 1000;

  for (const showId of showIds) {
    const showRow = showById.get(showId);
    if (!showRow) continue; // cache miss (show removed from TVMaze, etc.) - nothing to render
    const show = toShowSummary(showRow);
    const episodes = (episodesByShow.get(showId) ?? []).sort(compareEpisodeOrder);
    // A card's "current"/upcoming episode should never be one that hasn't
    // aired yet - the list is only meant to grow to include an episode once
    // it's actually out, not the moment TVMaze has it scheduled.
    const airedEpisodes = episodes.filter((ep) => ep.airdate && ep.airdate <= today);

    const watchedEpisodes = episodes
      .map((ep) => ({ episode: ep, watched: watchedByEpisodeId.get(ep.id) }))
      .filter((e) => e.watched !== undefined);

    for (const { episode, watched } of watchedEpisodes) {
      sections.watched.push({
        show,
        episode,
        watched: true,
        watchCount: watched!.watch_count,
        upcomingEpisodes: [],
        badge: null,
      });
    }

    if (watchedEpisodes.length === 0) {
      const [first, ...rest] = airedEpisodes;
      if (!first) continue; // tracked show with nothing aired yet
      sections.notStarted.push({ show, episode: first, watched: false, watchCount: 1, upcomingEpisodes: rest, badge: null });
      continue;
    }

    const skippedEpisodeIds = computeSkippedEpisodeIds(airedEpisodes, watchedByEpisodeId);
    const unwatched = airedEpisodes.filter((ep) => !watchedByEpisodeId.has(ep.id) && !skippedEpisodeIds.has(ep.id));
    if (unwatched.length === 0) continue; // fully caught up (or everything left unwatched was skipped) - no live card

    const [current, ...upcoming] = unwatched;
    const lastWatchedAt = watchedEpisodes.reduce((max, e) => Math.max(max, new Date(e.watched!.watched_at).getTime()), -Infinity);
    const maxWatchedSeasonNumber = watchedEpisodes.reduce((max, e) => Math.max(max, e.episode.seasonNumber), -Infinity);

    let badge: "LATEST" | "NEW" | null = null;
    if (current.seasonNumber > maxWatchedSeasonNumber) badge = "NEW";
    else if (upcoming.length === 0 && showRow.status === "Running") badge = "LATEST";

    const card: WatchListCard = { show, episode: current, watched: false, watchCount: 1, upcomingEpisodes: upcoming, badge };
    // Active either because the user watched something recently, or because
    // a fresh episode just aired regardless of how stale their own activity
    // is - otherwise a show revived after a long hiatus (e.g. new season
    // dropping a year after the last watched episode) would get buried in
    // Watch Later despite having something genuinely new to watch. This only
    // affects which section the card lands in, not its order within it - see
    // the sort below.
    const airedAt = current.airdate ? new Date(current.airdate).getTime() : 0;
    const recentlyAired = current.airdate !== "" && now - airedAt <= recencyWindowMs;
    const isActive = now - lastWatchedAt <= recencyWindowMs || recentlyAired;
    // A true season/series premiere (the NEW badge) gets spotlighted at the
    // top of Watch Next for a few weeks, separate from - and much narrower
    // than - the "isActive" hiatus-revival exception above: an ordinary new
    // episode of a show already mid-season (no badge) never spotlights, it
    // just sorts by lastWatchedAt like everything else.
    const isRecentPremiere = badge === "NEW" && now - airedAt <= premiereSpotlightWindowMs;
    (isActive ? activeCards : laterCards).push({ card, lastWatchedAt, isRecentPremiere, airedAt });
  }

  // Recent premieres float to the top (most-recently-aired first), then the
  // rest by most-recently-watched, per PRD §5.1.
  activeCards.sort((a, b) => {
    if (a.isRecentPremiere !== b.isRecentPremiere) return a.isRecentPremiere ? -1 : 1;
    return a.isRecentPremiere ? b.airedAt - a.airedAt : b.lastWatchedAt - a.lastWatchedAt;
  });
  laterCards.sort((a, b) => b.lastWatchedAt - a.lastWatchedAt);
  sections.watchNext = activeCards.map((c) => c.card);
  sections.watchLater = laterCards.map((c) => c.card);

  // Newest-first temporarily, to cheaply take the most recent page - then
  // reversed below to the display order the app actually wants (oldest at
  // top, most recent at the bottom, right above Watch Next - see
  // WatchListStore.tsx's advanceEpisode, which already appends new watches
  // to the end of this array to match).
  sections.watched.sort(
    (a, b) => new Date(watchedAtByEpisodeId.get(b.episode.id)!).getTime() - new Date(watchedAtByEpisodeId.get(a.episode.id)!).getTime(),
  );
  sections.hasMoreWatched = sections.watched.length > WATCHED_PAGE_SIZE;
  sections.watched = sections.watched.slice(0, WATCHED_PAGE_SIZE).reverse();

  sections.notStarted.sort((a, b) => {
    const aAdded = addedAtByShow.get(a.show.id) ?? "";
    const bAdded = addedAtByShow.get(b.show.id) ?? "";
    return bAdded.localeCompare(aAdded);
  });

  return sections;
}
