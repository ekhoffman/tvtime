import type { CastMember, Episode, EpisodeWithWatchState, Season, Show } from "@/lib/data/types";
import { hasAired, toAirstampOrNull, today } from "@/lib/data/episode-utils";
import { formatAirTime } from "@/lib/format";
import { createClient } from "@/lib/supabase/client";
import { getShowCast, getShowFull, searchShows, type TvMazeCastCredit, type TvMazeShowFull } from "@/lib/tvmaze/client";

const CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function stripHtml(html: string | null): string {
  return (html ?? "").replace(/<[^>]+>/g, "");
}

// TVMaze sometimes sends "" instead of null for a date field (seen on e.g.
// Firefly's episode airdates) - Postgres date columns reject "" outright.
function toDateOrNull(value: string | null | undefined): string | null {
  return value || null;
}

// Format/franchise shows (Taskmaster, Bake Off, Big Brother, ...) are
// licensed to multiple countries, and TVMaze often lists the local version
// under the exact same bare name as the original with no qualifier (e.g.
// Taskmaster AU is just "Taskmaster" - confirmed by hand earlier when this
// exact show was first tracked). Only append " (AU)"-style disambiguation
// when another TVMaze show genuinely shares this exact name - real one-off
// shows are left untouched, so this never adds noise for the common case.
async function resolveDisplayName(full: TvMazeShowFull): Promise<string> {
  const countryCode = full.network?.country?.code ?? full.webChannel?.country?.code;
  if (!countryCode) return full.name;

  const matches = await searchShows(full.name);
  const hasCollision = matches.some((m) => m.id !== full.id && m.name.toLowerCase() === full.name.toLowerCase());
  return hasCollision ? `${full.name} (${countryCode})` : full.name;
}

// No stable TVMaze id for a cast credit, so refresh by replacing wholesale.
// Shared by the full refresh below and the lightweight backfill in
// ensureShowCached, so a show that somehow ended up with zero cast_members
// (e.g. seeded directly rather than through this function, or an earlier
// insert that failed after the show row itself had already been marked
// fresh) gets fixed without needing a full show/episodes re-fetch.
async function cacheCast(showId: number, cast: TvMazeCastCredit[]): Promise<void> {
  const supabase = createClient();
  await supabase.from("cast_members").delete().eq("show_id", showId);
  if (cast.length === 0) return;
  const { error } = await supabase.from("cast_members").insert(
    cast.map((c, index) => ({
      show_id: showId,
      person_name: c.person.name,
      character_name: c.character.name,
      image_url: c.person.image?.medium ?? null,
      sort_order: index,
    })),
  );
  if (error) throw new Error(`Failed to cache cast for show ${showId}: ${error.message}`);
}

// First fetch of any show triggers a full TVMaze fetch (show + seasons +
// episodes + cast in one call) and caches it; later reads just hit Supabase
// until the cache goes stale (PRD §4 caching strategy).
//
// In-flight de-dup: getShowDetail/getCastMembers/getSeasons all call this
// first, and in a client SPA they can genuinely run concurrently (e.g. two
// components mounting together on the same showId route) - without this,
// concurrent calls would race cacheCast's non-idempotent delete+insert on
// cast_members. Memoizing the in-flight PROMISE (not the result) per showId
// means concurrent callers share one execution; the `.finally()` eviction
// matters - without it, a later, genuinely separate visit after this
// promise has settled would incorrectly keep returning the stale resolved
// promise forever instead of re-running the staleness check.
const inFlightEnsureShowCached = new Map<number, Promise<void>>();

export async function ensureShowCached(showId: number): Promise<void> {
  const existing = inFlightEnsureShowCached.get(showId);
  if (existing) return existing;

  const promise = ensureShowCachedUncached(showId).finally(() => {
    inFlightEnsureShowCached.delete(showId);
  });
  inFlightEnsureShowCached.set(showId, promise);
  return promise;
}

async function ensureShowCachedUncached(showId: number): Promise<void> {
  const supabase = createClient();
  const [{ data: cached }, { count: castCount }] = await Promise.all([
    supabase.from("shows").select("tvmaze_updated_at").eq("id", showId).maybeSingle(),
    supabase.from("cast_members").select("id", { count: "exact", head: true }).eq("show_id", showId),
  ]);

  const isStale = !cached || Date.now() - new Date(cached.tvmaze_updated_at).getTime() > CACHE_TTL_MS;
  if (!isStale) {
    // Cheap, cast-only backfill for a show that's otherwise fully cached -
    // covers shows that predate cast_members, or were seeded directly. Not
    // folded into the staleness check itself: a show with genuinely no cast
    // on TVMaze would otherwise force a full re-fetch on every single view.
    // Best-effort: this is the fast, no-network path for every other show on
    // every other page view, so a flaky TVMaze request here shouldn't take
    // the whole page down - it'll just retry next visit since castCount stays 0.
    if (!castCount) {
      try {
        await cacheCast(showId, await getShowCast(showId));
      } catch (err) {
        console.error(`Cast backfill failed for show ${showId}`, err);
      }
    }
    return;
  }

  const full = await getShowFull(showId);
  if (!full) {
    if (cached) return; // TVMaze hiccup or show pulled — serve what we already have
    throw new Error(`TVMaze has no show with id ${showId}`);
  }

  const displayName = await resolveDisplayName(full);

  const { error: showError } = await supabase.from("shows").upsert({
    id: full.id,
    name: displayName,
    status: full.status,
    network: full.network?.name ?? full.webChannel?.name ?? null,
    premiered: toDateOrNull(full.premiered),
    ended: toDateOrNull(full.ended),
    runtime_minutes: full.averageRuntime,
    air_time: full.schedule.time || null,
    genres: full.genres,
    summary: stripHtml(full.summary),
    // medium (~210x295) rather than original (~680x1000) everywhere below:
    // these render as small thumbnails almost everywhere in the app (the
    // one larger use, Show Detail's ~124px-wide hero poster, is still well
    // covered), and skipping the full-size image avoids needing any resize
    // step (Next's image optimizer can't run on Cloudflare Workers without
    // paying for the Images product, which this app doesn't need). The
    // backdrop is rendered blurred, so the lower resolution isn't visible.
    poster_url: full.image?.medium ?? full.image?.original ?? null,
    backdrop_url: full.image?.medium ?? full.image?.original ?? null,
    tvmaze_updated_at: new Date().toISOString(),
  });
  if (showError) throw new Error(`Failed to cache show ${full.id}: ${showError.message}`);

  const seasons = full._embedded.seasons;
  const episodes = full.episodes;
  const seasonIdByNumber = new Map(seasons.map((s) => [s.number, s.id]));

  // Cast caching only depends on the show row (already upserted above), not
  // on seasons/episodes - kicked off now and awaited at the very end so it
  // overlaps with the seasons/episodes writes below instead of adding its
  // own two sequential round trips on top of them.
  const cacheCastPromise = cacheCast(full.id, full._embedded.cast);

  // The renumbered/deleted-episode diagnostic (read-only, just logs
  // warnings below) has to read the OLD episode rows before the upsert
  // overwrites them, so it can't run concurrently with that upsert - but it
  // has no dependency on the seasons upsert, so it runs alongside that
  // instead of after it.
  const [{ error: seasonsError }, { data: existingEpisodes }] = await Promise.all([
    seasons.length > 0
      ? supabase.from("seasons").upsert(
          seasons.map((s) => ({
            id: s.id,
            show_id: full.id,
            number: s.number,
            // Specials excluded - they're pulled into their own Specials group
            // rather than counted against the numbered season they aired near.
            episode_count: episodes.filter((e) => e.season === s.number && e.type === "regular").length,
            premiered: toDateOrNull(s.premiereDate),
            poster_url: s.image?.medium ?? s.image?.original ?? null,
            episode_order: s.episodeOrder ?? null,
          })),
        )
      : Promise.resolve({ error: null }),
    // Upserts by TVMaze ID (below) silently absorbs a renumbered episode and
    // can't detect a deleted one at all - both are rare per PRD §10, but worth
    // a log line to notice when they happen rather than a season quietly
    // reading wrong until someone notices by eye.
    supabase.from("episodes").select("id, season_number, episode_number").eq("show_id", full.id),
  ]);
  if (seasonsError) throw new Error(`Failed to cache seasons for show ${full.id}: ${seasonsError.message}`);

  // Episodes with no matching season entry (rare) would violate the
  // not-null season_id FK — skip those rather than failing the whole batch.
  const cacheableEpisodes = episodes.filter((e) => seasonIdByNumber.has(e.season));
  if (cacheableEpisodes.length > 0) {
    const { error } = await supabase.from("episodes").upsert(
      cacheableEpisodes.map((e) => ({
        id: e.id,
        show_id: full.id,
        season_id: seasonIdByNumber.get(e.season),
        season_number: e.season,
        episode_number: e.number,
        name: e.name,
        summary: stripHtml(e.summary),
        airdate: toDateOrNull(e.airdate),
        airstamp: toAirstampOrNull(e),
        runtime_minutes: e.runtime,
        image_url: e.image?.medium ?? e.image?.original ?? null,
        type: e.type,
        tvmaze_updated_at: new Date().toISOString(),
      })),
    );
    if (error) throw new Error(`Failed to cache episodes for show ${full.id}: ${error.message}`);
  }

  await cacheCastPromise;

  if (existingEpisodes && existingEpisodes.length > 0) {
    const freshById = new Map(episodes.map((e) => [e.id, e]));
    for (const existing of existingEpisodes) {
      const fresh = freshById.get(existing.id);
      if (!fresh) {
        console.warn(`[ensureShowCached] episode ${existing.id} (show ${full.id}) is gone from TVMaze's response - deleted upstream?`);
      } else if (fresh.season !== existing.season_number || fresh.number !== existing.episode_number) {
        console.warn(
          `[ensureShowCached] episode ${existing.id} (show ${full.id}) renumbered: was S${existing.season_number}E${existing.episode_number}, now S${fresh.season}E${fresh.number}`,
        );
      }
    }
  }
}

export async function getShowDetail(showId: number, userId: string): Promise<Show | null> {
  const supabase = createClient();
  await ensureShowCached(showId);

  // Server-side equivalents of hasAired: aired once the airstamp has passed,
  // or - with no airstamp - on the whole of its local airdate. Quoted since
  // an ISO timestamp's own "." and ":" would otherwise break PostgREST's
  // or() filter syntax.
  const todayStr = today();
  const nowStr = `"${new Date().toISOString()}"`;
  const airedFilter = `airstamp.lte.${nowStr},and(airstamp.is.null,airdate.lte.${todayStr})`;
  const unairedFilter = `airdate.is.null,airstamp.gt.${nowStr},and(airstamp.is.null,airdate.gt.${todayStr})`;

  // watched_episodes now carries show_id directly, so this no longer depends
  // on the episode ids fetched below. All three episode counts are filtered
  // to type="regular" - specials don't count toward progress (TV Time didn't
  // count them either, and TVMaze itself excludes them from an episode's
  // "position" in a season).
  const [{ data: show }, { count: seasonsCount }, { data: tracked }, { count: airedEpisodes }] = await Promise.all([
    supabase.from("shows").select("*").eq("id", showId).maybeSingle(),
    supabase.from("seasons").select("id", { count: "exact", head: true }).eq("show_id", showId),
    supabase
      .from("tracked_shows")
      .select("id, rewatch_started_at")
      .eq("user_id", userId)
      .eq("show_id", showId)
      .is("removed_at", null)
      .maybeSingle(),
    // The progress bar's denominator: only episodes that have actually
    // aired count toward it, so tracking a show early doesn't show a
    // permanently-stuck-at-1% bar against dozens of unaired episodes.
    supabase.from("episodes").select("id", { count: "exact", head: true }).eq("show_id", showId).eq("type", "regular").or(airedFilter),
  ]);

  if (!show) return null;

  // If a rewatch is active, only watches on or after its boundary count
  // toward this cycle's progress - a pre-rewatch row is stale history (still
  // kept, still shown in the Watched section), not evidence this cycle has
  // seen the episode yet. Depends on `tracked` above, so these two can't join
  // the first Promise.all - only actually adds a round trip while rewatching,
  // which is the uncommon case.
  const rewatchStartedAt = tracked?.rewatch_started_at ?? null;

  let watchedCountQuery = supabase
    .from("watched_episodes")
    .select("id, episodes!inner(type)", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("show_id", showId)
    .eq("episodes.type", "regular");
  if (rewatchStartedAt) watchedCountQuery = watchedCountQuery.gte("watched_at", rewatchStartedAt);

  // Confirmed-watched-anyway despite not having aired (see the Unaired
  // Episode confirm modal) still needs to count toward the denominator -
  // otherwise marking one watched could push progress past 100%.
  let unairedWatchedCountQuery = supabase
    .from("watched_episodes")
    .select("id, episodes!inner(type, airdate, airstamp)", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("show_id", showId)
    .eq("episodes.type", "regular")
    .or(unairedFilter, { foreignTable: "episodes" });
  if (rewatchStartedAt) unairedWatchedCountQuery = unairedWatchedCountQuery.gte("watched_at", rewatchStartedAt);

  const [{ count: watchedCount }, { count: unairedWatchedCount }] = await Promise.all([watchedCountQuery, unairedWatchedCountQuery]);

  const progressTotal = (airedEpisodes ?? 0) + (unairedWatchedCount ?? 0);

  return {
    id: show.id,
    name: show.name,
    posterUrl: show.poster_url ?? undefined,
    network: show.network ?? undefined,
    year: show.premiered ? show.premiered.slice(0, 4) : undefined,
    status: show.status,
    premiered: show.premiered ?? "",
    seasonsCount: seasonsCount ?? 0,
    genres: show.genres ?? [],
    summary: show.summary ?? "",
    runtimeMinutes: show.runtime_minutes ?? 0,
    airTime: show.air_time ? (formatAirTime(show.air_time) ?? undefined) : undefined,
    backdropUrl: show.backdrop_url ?? undefined,
    watchStatus: tracked ? "Watching" : "Not Watching",
    progressPercent: progressTotal ? Math.round(((watchedCount ?? 0) / progressTotal) * 100) : 0,
  };
}

export async function getCastMembers(showId: number): Promise<CastMember[]> {
  const supabase = createClient();
  await ensureShowCached(showId);

  const { data } = await supabase.from("cast_members").select("*").eq("show_id", showId).order("sort_order");

  return (data ?? []).map((c) => ({
    id: c.id,
    name: c.person_name,
    character: c.character_name,
    imageUrl: c.image_url ?? undefined,
  }));
}

export async function getSeasons(showId: number, userId: string): Promise<Season[]> {
  const supabase = createClient();
  await ensureShowCached(showId);

  // watched_episodes now carries show_id directly, so this no longer depends
  // on episodeRows below - runs concurrently with the season/episode fetch
  // instead of waiting on it first.
  const [{ data: seasonRows }, { data: episodeRows }, { data: watched }, { data: tracked }] = await Promise.all([
    supabase.from("seasons").select("*").eq("show_id", showId).order("number"),
    supabase.from("episodes").select("*").eq("show_id", showId).order("season_number").order("episode_number"),
    supabase.from("watched_episodes").select("episode_id, watched_at, watch_count").eq("user_id", userId).eq("show_id", showId),
    supabase.from("tracked_shows").select("rewatch_started_at").eq("user_id", userId).eq("show_id", showId).is("removed_at", null).maybeSingle(),
  ]);

  // Same boundary-filtering rule as getShowDetail/getLiveTrioSections - a
  // watched_episodes row that predates an active rewatch's start doesn't
  // count as watched for this cycle (episodesView, isShowFullyWatched,
  // computeShowProgressPercent, and findResumePoint all inherit this
  // automatically since they're all downstream of this single choke point).
  const rewatchStartedAt = tracked?.rewatch_started_at ?? null;
  const watchedById = new Map<number, { watched_at: string; watch_count: number }>();
  for (const w of watched ?? []) {
    if (rewatchStartedAt === null || w.watched_at >= rewatchStartedAt) watchedById.set(w.episode_id, w);
  }

  function toEpisode(e: NonNullable<typeof episodeRows>[number]): EpisodeWithWatchState {
    const watched = watchedById.get(e.id);
    const base: Episode = {
      id: e.id,
      showId: e.show_id,
      seasonId: e.season_id,
      seasonNumber: e.season_number,
      episodeNumber: e.episode_number,
      name: e.name,
      summary: e.summary ?? "",
      airdate: e.airdate ?? "",
      airstamp: e.airstamp ?? undefined,
      imageUrl: e.image_url ?? undefined,
      isSpecial: e.type !== "regular",
    };
    return { ...base, watched: Boolean(watched), watchCount: watched?.watch_count ?? 0 };
  }

  const highestSeasonNumber = Math.max(0, ...(seasonRows ?? []).map((s) => s.number));

  const unexpandedSeasons = (seasonRows ?? [])
    .map((s) => {
      // Specials keep whatever real season TVMaze happened to log them under,
      // but they're excluded here and collected into their own group below -
      // matching TV Time's "own collapsed section" behavior, not mixed in.
      const episodes = (episodeRows ?? []).filter((e) => e.season_id === s.id && e.type === "regular").map(toEpisode);
      return {
        id: s.id,
        showId: s.show_id,
        number: s.number,
        episodeCount: s.episode_count,
        watchedCount: episodes.filter((e) => e.watched).length,
        // Unaired episodes don't count toward the progress bar's denominator
        // unless someone's actually confirmed watching one anyway (the Unaired
        // Episode modal) - otherwise a currently-airing season would be stuck
        // showing e.g. 3/22 all season.
        progressTotal: episodes.filter((e) => hasAired(e) || e.watched).length,
        isSpecials: false,
        episodes,
      };
    })
    // TVMaze lists a season as soon as it's announced/confirmed, often well
    // before it has any episode data - e.g. Silo's fourth season, which
    // exists as a season row with a premiere date but zero episodes.
    // Showing that season would have nothing to actually display, and its
    // 0/0 watched-vs-total also trivially satisfies >= checks elsewhere
    // (see SeasonRow/EpisodesView/ShowHeader's "full" comparisons), making
    // it render as already complete - excluding it here is the single choke
    // point every consumer of getSeasons shares, rather than needing each of
    // them to separately special-case an empty season.
    .filter((s) => s.episodeCount > 0);

  // Default-expand only the first season (in air order) with something left
  // to watch - specials don't count toward this, they always start
  // collapsed. If nothing qualifies (the show's fully watched, or has no
  // seasons yet), nothing is expanded by default.
  const firstUnwatchedSeason = unexpandedSeasons.find((s) => s.watchedCount < s.episodeCount);

  const seasons: Season[] = unexpandedSeasons.map((s) => ({
    ...s,
    expanded: firstUnwatchedSeason !== undefined && s.id === firstUnwatchedSeason.id,
  }));

  const specialEpisodes = (episodeRows ?? [])
    .filter((e) => e.type !== "regular")
    .map(toEpisode)
    .sort((a, b) => a.airdate.localeCompare(b.airdate));

  if (specialEpisodes.length > 0) {
    seasons.push({
      id: -1,
      showId,
      number: highestSeasonNumber + 1,
      episodeCount: specialEpisodes.length,
      watchedCount: specialEpisodes.filter((e) => e.watched).length,
      progressTotal: specialEpisodes.filter((e) => hasAired(e) || e.watched).length,
      expanded: false,
      isSpecials: true,
      episodes: specialEpisodes,
    });
  }

  return seasons;
}
