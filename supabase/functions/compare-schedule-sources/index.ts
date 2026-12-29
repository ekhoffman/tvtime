// Temporary experiment: does TMDB schedule reality TV (Bravo especially)
// more accurately than TVMaze? Once a day per tracked, not-ended show, this
// records what each source currently says the airdate is for every episode
// near "now" (see WINDOW_* below) into schedule_source_snapshots. After an
// episode airs, the two sources' settled answer is the ground truth, and
// every earlier snapshot can be scored against it - see supabase/schema.sql's
// "Migration: schedule source comparison" section for the scoring view.
// Can be torn down (function, cron job, both tables, view) once there's
// enough data to decide.
//
// Invoked every 10 minutes by pg_cron; each run takes one small batch of
// shows not yet captured today (UTC), for the same 150s-wall-clock reason as
// refresh-shows. Once every show's been captured, later runs that day are
// a single cheap query and a no-op.
//
// The TVMaze side is read from our own episodes table rather than TVMaze
// itself - refresh-shows keeps it within a few hours of TVMaze already, and
// it's what the app actually shows users.
import { createClient } from "npm:@supabase/supabase-js@2";

const TVMAZE_BASE = "https://api.tvmaze.com";
const TMDB_BASE = "https://api.themoviedb.org/3";
const DAY_MS = 24 * 60 * 60 * 1000;
const BATCH_SIZE = 15;
// Past episodes stay in the window long enough to capture their settled
// (post-air) dates; future ones far enough out to see early announcements.
const WINDOW_PAST_DAYS = 14;
const WINDOW_FUTURE_DAYS = 90;
// A show TMDB couldn't be matched to is re-tried after this long, not every day.
const UNMATCHED_RETRY_DAYS = 7;

type Supabase = ReturnType<typeof createClient>;

// Either name works - the secret is often set under the same name as the
// frontend's own .env.local entry.
const tmdbKey = (Deno.env.get("TMDB_API_KEY") ?? Deno.env.get("VITE_TMDB_API_KEY"))?.trim() ?? "";

// Same v3-key-or-v4-token handling as lib/tmdb/client.ts.
async function tmdbGet<T>(path: string, params: Record<string, string> = {}): Promise<T | null> {
  const url = new URL(`${TMDB_BASE}${path}`);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const isBearer = tmdbKey.startsWith("eyJ");
  if (!isBearer) url.searchParams.set("api_key", tmdbKey);
  const res = await fetch(url, isBearer ? { headers: { Authorization: `Bearer ${tmdbKey}` } } : undefined);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`TMDB request failed (${res.status}): ${path}`);
  return res.json();
}

async function tvMazeGet<T>(path: string): Promise<T | null> {
  const res = await fetch(`${TVMAZE_BASE}${path}`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`TVMaze request failed (${res.status}): ${path}`);
  return res.json();
}

function isoDate(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

type Mapping = { show_id: number; tmdb_id: number | null; resolved_at: string };

// TVMaze show id -> TMDB show id, via the show's IMDb id (falling back to
// TheTVDB's). Also records TVMaze's show type ("Reality", "Scripted", ...)
// so results can be split by genre of show later.
async function resolveMapping(supabase: Supabase, showId: number): Promise<number | null> {
  const show = await tvMazeGet<{ type: string | null; externals: { imdb: string | null; thetvdb: number | null } }>(
    `/shows/${showId}`,
  );
  let tmdbId: number | null = null;
  if (show?.externals.imdb) {
    const found = await tmdbGet<{ tv_results: { id: number }[] }>(`/find/${show.externals.imdb}`, { external_source: "imdb_id" });
    tmdbId = found?.tv_results[0]?.id ?? null;
  }
  if (tmdbId === null && show?.externals.thetvdb) {
    const found = await tmdbGet<{ tv_results: { id: number }[] }>(`/find/${show.externals.thetvdb}`, { external_source: "tvdb_id" });
    tmdbId = found?.tv_results[0]?.id ?? null;
  }
  const { error } = await supabase.from("schedule_source_shows").upsert({
    show_id: showId,
    tvmaze_type: show?.type ?? null,
    tmdb_id: tmdbId,
    resolved_at: new Date().toISOString(),
  });
  if (error) throw new Error(`Failed to save TMDB mapping for show ${showId}: ${error.message}`);
  return tmdbId;
}

type TmdbShow = {
  last_episode_to_air: { season_number: number } | null;
  next_episode_to_air: { season_number: number } | null;
  [key: `season/${number}`]: { episodes: { season_number: number; episode_number: number; air_date: string | null }[] } | undefined;
};

async function captureShow(supabase: Supabase, showId: number, mapping: Mapping | undefined, today: string): Promise<number> {
  const now = Date.now();
  let tmdbId = mapping?.tmdb_id ?? null;
  if (!mapping || (tmdbId === null && now - new Date(mapping.resolved_at).getTime() > UNMATCHED_RETRY_DAYS * DAY_MS)) {
    tmdbId = await resolveMapping(supabase, showId);
  }

  let rows: Record<string, unknown>[] = [];
  if (tmdbId !== null) {
    const windowStart = isoDate(now - WINDOW_PAST_DAYS * DAY_MS);
    const windowEnd = isoDate(now + WINDOW_FUTURE_DAYS * DAY_MS);
    const inWindow = (d: string | null) => d !== null && d >= windowStart && d <= windowEnd;

    const [{ data: episodes, error }, summary] = await Promise.all([
      supabase
        .from("episodes")
        .select("id, season_number, episode_number, airdate")
        .eq("show_id", showId)
        .eq("type", "regular"),
      tmdbGet<TmdbShow>(`/tv/${tmdbId}`),
    ]);
    if (error) throw new Error(`Failed to read episodes for show ${showId}: ${error.message}`);

    // Seasons worth comparing: any with a TVMaze episode near now, plus
    // whatever TMDB considers its latest/upcoming season - a season only one
    // source knows about yet is exactly the kind of gap this should catch.
    const seasons = new Set<number>();
    for (const e of episodes ?? []) if (inWindow(e.airdate)) seasons.add(e.season_number);
    if (summary?.last_episode_to_air) seasons.add(summary.last_episode_to_air.season_number);
    if (summary?.next_episode_to_air) seasons.add(summary.next_episode_to_air.season_number);
    seasons.delete(0); // TMDB's specials season

    if (seasons.size > 0) {
      // One request for every season's episode list (TMDB allows up to 20 appends).
      const seasonList = [...seasons].slice(0, 20);
      const detail = await tmdbGet<TmdbShow>(`/tv/${tmdbId}`, {
        append_to_response: seasonList.map((n) => `season/${n}`).join(","),
      });

      type Row = { season: number; episode: number; tvmazeId: number | null; tvmaze: string | null; tmdb: string | null };
      const byKey = new Map<string, Row>();
      const row = (season: number, episode: number) => {
        const key = `${season}x${episode}`;
        if (!byKey.has(key)) byKey.set(key, { season, episode, tvmazeId: null, tvmaze: null, tmdb: null });
        return byKey.get(key)!;
      };
      for (const e of episodes ?? []) {
        if (!seasons.has(e.season_number) || e.episode_number === null) continue;
        const r = row(e.season_number, e.episode_number);
        r.tvmazeId = e.id;
        r.tvmaze = e.airdate;
      }
      for (const n of seasonList) {
        for (const e of detail?.[`season/${n}`]?.episodes ?? []) row(e.season_number, e.episode_number).tmdb = e.air_date || null;
      }

      // Undated episodes are kept too: "one source has a date, the other
      // doesn't yet" is one of the things being measured.
      rows = [...byKey.values()]
        .filter((r) => inWindow(r.tvmaze) || inWindow(r.tmdb) || ((r.tvmaze === null) !== (r.tmdb === null)))
        .map((r) => ({
          captured_on: today,
          show_id: showId,
          season_number: r.season,
          episode_number: r.episode,
          tvmaze_episode_id: r.tvmazeId,
          tvmaze_airdate: r.tvmaze,
          tmdb_airdate: r.tmdb,
        }));
    }
  }

  if (rows.length > 0) {
    const { error } = await supabase
      .from("schedule_source_snapshots")
      .upsert(rows, { onConflict: "show_id,season_number,episode_number,captured_on" });
    if (error) throw new Error(`Failed to save snapshots for show ${showId}: ${error.message}`);
  }
  const { error: markError } = await supabase
    .from("schedule_source_shows")
    .update({ last_captured_on: today })
    .eq("show_id", showId);
  if (markError) throw new Error(`Failed to mark show ${showId} captured: ${markError.message}`);
  return rows.length;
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
  if (!tmdbKey) {
    return new Response(JSON.stringify({ error: "TMDB_API_KEY is not set" }), { status: 500 });
  }
  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  if (!(await isCronRequest(req, supabase))) {
    return new Response(JSON.stringify({ error: "Forbidden" }), {
      status: 403,
      headers: { "Content-Type": "application/json" },
    });
  }
  const today = isoDate(Date.now());

  const [{ data: tracked, error: trackedError }, { data: mappings, error: mappingsError }] = await Promise.all([
    supabase.from("tracked_shows").select("show_id, shows!inner(status)").is("removed_at", null).neq("shows.status", "Ended"),
    supabase.from("schedule_source_shows").select("show_id, tmdb_id, resolved_at, last_captured_on"),
  ]);
  const queryError = trackedError ?? mappingsError;
  if (queryError) return new Response(JSON.stringify({ error: queryError.message }), { status: 500 });

  const mappingById = new Map((mappings ?? []).map((m) => [m.show_id as number, m]));
  const showIds = [...new Set((tracked ?? []).map((r) => r.show_id as number))];
  const pending = showIds.filter((id) => mappingById.get(id)?.last_captured_on !== today);
  const batch = pending.slice(0, BATCH_SIZE);

  let snapshotRows = 0;
  const errors: Record<number, string> = {};
  const results = await Promise.allSettled(batch.map((id) => captureShow(supabase, id, mappingById.get(id), today)));
  results.forEach((result, idx) => {
    if (result.status === "fulfilled") snapshotRows += result.value;
    else errors[batch[idx]] = String(result.reason);
  });

  const summary = { shows: showIds.length, pending: pending.length, batched: batch.length, snapshotRows, errors };
  console.log("[compare-schedule-sources]", JSON.stringify(summary));
  return new Response(JSON.stringify(summary), { headers: { "Content-Type": "application/json" } });
});
