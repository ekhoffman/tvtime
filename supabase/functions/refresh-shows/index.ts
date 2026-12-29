// Rolling TVMaze refresh job (PRD §4/§9.7) — invoked every few minutes by a
// pg_cron + pg_net schedule (see supabase/schema.sql's "Migration: nightly
// refresh cron job" section) so new episodes/season info surface for tracked
// shows without a user needing to open the show first. This intentionally
// does NOT share code with lib/data/shows.ts / lib/tvmaze/client.ts: those
// are bundled by Vite for the browser, while this runs on Supabase's Deno
// edge runtime, a separate module resolution boundary.
//
// Each invocation processes one small, oldest-refreshed-first batch and
// returns — it does NOT loop with in-process sleeps between batches.
// Supabase's free-plan Edge Functions have a hard 150s wall-clock limit per
// invocation (confirmed by hand: an earlier version of this function that
// looped batches with a 10s inter-batch delay hit WORKER_RESOURCE_LIMIT at
// exactly 150158ms once there were enough tracked shows to need more than
// one batch). Splitting the work across many small, frequent invocations
// instead of one long-running one sidesteps that limit entirely and still
// self-throttles under TVMaze's ~20-requests/10s rate limit, since each
// invocation only ever issues one batch's worth of requests.
//
// Scope, deliberately narrower than the client's ensureShowCached:
//  - Refreshes shows/seasons/episodes only — not cast_members (no PRD
//    requirement to keep cast fresh; the client's lazy backfill in
//    ensureShowCached already covers it on next visit) and not display-name
//    disambiguation (resolveDisplayName's collision search only matters once,
//    at first-cache time — omitting `name` from the upsert below leaves an
//    already-disambiguated name untouched instead of reverting it).
//  - Shows that ended >90 days ago only become refresh-eligible again after
//    a week (PRD §4 "reduce refresh frequency to save API calls") —
//    everything else (Running, or ended recently) is eligible on every run.
import { createClient } from "npm:@supabase/supabase-js@2";

const TVMAZE_BASE = "https://api.tvmaze.com";
const DAY_MS = 24 * 60 * 60 * 1000;
const ENDED_STALE_THRESHOLD_DAYS = 90;
const ENDED_REFRESH_INTERVAL_DAYS = 7;

// TVMaze allows ~20 requests/10s per IP; each show refresh below issues 2
// requests (show + episodes), so one 8-show batch (16 requests) per
// invocation keeps a single run comfortably under that.
const BATCH_SIZE = 8;

function stripHtml(html: string | null): string {
  return (html ?? "").replace(/<[^>]+>/g, "");
}

// TVMaze sometimes sends "" instead of null for a date field — Postgres date
// columns reject "" outright (same fix as lib/data/shows.ts's toDateOrNull).
function toDateOrNull(value: string | null | undefined): string | null {
  return value || null;
}

// Same as lib/data/episode-utils.ts's toAirstampOrNull: TVMaze fills in a
// placeholder noon-UTC airstamp when an episode has no set air time, so only
// keep it when airtime is real.
function toAirstampOrNull(episode: { airtime?: string | null; airstamp?: string | null }): string | null {
  return episode.airtime && episode.airstamp ? episode.airstamp : null;
}

// Both pre-batch queries below (tracked_shows, shows) occasionally fail with
// a bare "Gateway Timeout" that has nothing to do with query cost - they're
// a handful of trivial, well-indexed rows (under 1,000 total). Confirmed via
// Supabase's own logs: PostgREST's Warp server logs "Thread killed by
// timeout manager" for these at the exact same timestamps, with no
// corresponding slow query, lock contention, or connection-pool exhaustion
// anywhere in postgres_logs - this is a transient platform-side hiccup, not
// something our schema/indexes can fix. Since each hiccup fails the *entire*
// run (every show in the batch, not just one), and a retry a few hundred ms
// later reliably succeeds, a short retry here is cheap insurance against it
// turning a whole 5-minute tick into three days of "ATTENTION NEEDED"
// emails. Deliberately narrow: refreshShow's own per-show TVMaze/upsert
// calls are NOT wrapped in this - those already have per-show failure
// tracking via Promise.allSettled below and shouldn't get a second retry
// layer on top of that.
async function withRetry<T>(
  fn: () => Promise<{ data: T; error: { message: string } | null }>,
  attempts = 3,
): Promise<{ data: T; error: { message: string } | null }> {
  let result = await fn();
  for (let attempt = 1; attempt < attempts && result.error; attempt++) {
    await new Promise((resolve) => setTimeout(resolve, 500 * attempt));
    result = await fn();
  }
  return result;
}

async function tvMazeGet<T>(path: string): Promise<T | null> {
  const res = await fetch(`${TVMAZE_BASE}${path}`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`TVMaze request failed (${res.status}): ${path}`);
  return res.json();
}

async function getShowFull(showId: number) {
  const [show, episodes] = await Promise.all([
    tvMazeGet<any>(`/shows/${showId}?embed[]=seasons`),
    tvMazeGet<any[]>(`/shows/${showId}/episodes?specials=1`),
  ]);
  if (!show) return null;
  return { ...show, episodes: episodes ?? [] };
}

async function refreshShow(supabase: ReturnType<typeof createClient>, showId: number): Promise<void> {
  const full = await getShowFull(showId);
  if (!full) return; // pulled from TVMaze upstream — leave the cached copy as-is

  const { error: showError } = await supabase
    .from("shows")
    .update({
      // `name` intentionally omitted — see module comment.
      status: full.status,
      network: full.network?.name ?? full.webChannel?.name ?? null,
      premiered: toDateOrNull(full.premiered),
      ended: toDateOrNull(full.ended),
      runtime_minutes: full.averageRuntime,
      air_time: full.schedule?.time || null,
      genres: full.genres ?? [],
      summary: stripHtml(full.summary),
      poster_url: full.image?.medium ?? full.image?.original ?? null,
      backdrop_url: full.image?.medium ?? full.image?.original ?? null,
      tvmaze_updated_at: new Date().toISOString(),
    })
    .eq("id", showId);
  if (showError) throw new Error(`Failed to update show ${showId}: ${showError.message}`);

  const seasons: any[] = full._embedded?.seasons ?? [];
  const episodes: any[] = full.episodes;
  const seasonIdByNumber = new Map(seasons.map((s) => [s.number, s.id]));

  if (seasons.length > 0) {
    const { error } = await supabase.from("seasons").upsert(
      seasons.map((s) => ({
        id: s.id,
        show_id: showId,
        number: s.number,
        episode_count: episodes.filter((e) => e.season === s.number && e.type === "regular").length,
        premiered: toDateOrNull(s.premiereDate),
        poster_url: s.image?.medium ?? s.image?.original ?? null,
        episode_order: s.episodeOrder ?? null,
      })),
    );
    if (error) throw new Error(`Failed to upsert seasons for show ${showId}: ${error.message}`);
  }

  const cacheableEpisodes = episodes.filter((e) => seasonIdByNumber.has(e.season));
  if (cacheableEpisodes.length > 0) {
    const { error } = await supabase.from("episodes").upsert(
      cacheableEpisodes.map((e) => ({
        id: e.id,
        show_id: showId,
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
    if (error) throw new Error(`Failed to upsert episodes for show ${showId}: ${error.message}`);
  }
}

// Only the pg_cron timers may run this. The platform's own JWT check accepts the
// public anon key, which ships in the frontend, so the timers also send a
// secret kept in Vault (see schema.sql's "Migration: cron secret"). Retried
// because a failed lookup would otherwise skip a whole scheduled run.
async function isCronRequest(req: Request, supabase: any): Promise<boolean> {
  const candidate = req.headers.get("x-cron-secret");
  if (!candidate) return false;
  for (let attempt = 1; ; attempt++) {
    const { data, error } = await supabase.rpc("is_cron_secret", { candidate });
    if (!error) return data === true;
    if (attempt === 3) throw new Error(`Could not check the cron secret: ${error.message}`);
    await new Promise((resolve) => setTimeout(resolve, 500 * attempt));
  }
}

Deno.serve(async (req) => {
  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );
  if (!(await isCronRequest(req, supabase))) {
    return new Response(JSON.stringify({ error: "Forbidden" }), {
      status: 403,
      headers: { "Content-Type": "application/json" },
    });
  }

  const { data: trackedRows, error: trackedError } = await withRetry(() =>
    supabase.from("tracked_shows").select("show_id").is("removed_at", null),
  );
  if (trackedError) {
    await supabase.from("refresh_job_runs").insert({
      tracked_shows: 0,
      eligible: 0,
      batched: 0,
      refreshed: 0,
      failed: 0,
      fatal_error: trackedError.message,
    });
    return new Response(JSON.stringify({ error: trackedError.message }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }

  const showIds = [...new Set((trackedRows ?? []).map((r) => r.show_id as number))];

  const { data: showRows, error: showsError } = showIds.length
    ? await withRetry(() =>
        supabase
          .from("shows")
          .select("id, status, ended, tvmaze_updated_at")
          .in("id", showIds)
          .order("tvmaze_updated_at", { ascending: true }), // stalest first
      )
    : { data: [], error: null };
  if (showsError) {
    await supabase.from("refresh_job_runs").insert({
      tracked_shows: showIds.length,
      eligible: 0,
      batched: 0,
      refreshed: 0,
      failed: 0,
      fatal_error: showsError.message,
    });
    return new Response(JSON.stringify({ error: showsError.message }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }

  const now = Date.now();

  const eligible = (showRows ?? []).filter((show) => {
    const isLongEnded =
      show.status === "Ended" && show.ended && now - new Date(show.ended).getTime() > ENDED_STALE_THRESHOLD_DAYS * DAY_MS;
    if (!isLongEnded) return true; // running / recently-ended: eligible on every run
    const daysSinceRefresh = (now - new Date(show.tvmaze_updated_at).getTime()) / DAY_MS;
    return daysSinceRefresh >= ENDED_REFRESH_INTERVAL_DAYS;
  });

  // Only ever one batch per invocation (see module comment) — the next cron
  // tick picks up wherever this run left off, since it re-sorts by
  // tvmaze_updated_at (which this run's refreshes just bumped) every time.
  const batch = eligible.slice(0, BATCH_SIZE).map((s) => s.id as number);

  let refreshed = 0;
  let failed = 0;
  const errors: Record<number, string> = {};

  const results = await Promise.allSettled(batch.map((id) => refreshShow(supabase, id)));
  results.forEach((result, idx) => {
    if (result.status === "fulfilled") {
      refreshed++;
    } else {
      failed++;
      errors[batch[idx]] = String(result.reason);
    }
  });

  const summary = {
    trackedShows: showIds.length,
    eligible: eligible.length,
    batched: batch.length,
    refreshed,
    failed,
    errors,
  };
  console.log("[refresh-shows]", JSON.stringify(summary));

  await supabase.from("refresh_job_runs").insert({
    tracked_shows: showIds.length,
    eligible: eligible.length,
    batched: batch.length,
    refreshed,
    failed,
    errors,
  });

  return new Response(JSON.stringify(summary), { headers: { "Content-Type": "application/json" } });
});
