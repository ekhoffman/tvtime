-- TV Tracker schema — see tv-tracker-prd.md §3 for the design rationale.
-- Run this once in the Supabase SQL Editor on a fresh project.

-- ── Shared show metadata (cached from TVMaze) ──────────────────────────────

create table shows (
  id int primary key, -- TVMaze show ID
  name text not null,
  status text not null,
  network text,
  premiered date,
  ended date,
  runtime_minutes int,
  air_time text, -- TVMaze schedule.time, "HH:MM" 24-hour, null if no regular timeslot
  genres text[] not null default '{}',
  summary text,
  poster_url text,
  backdrop_url text,
  tvmaze_updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create table seasons (
  id int primary key, -- TVMaze season ID
  show_id int not null references shows(id) on delete cascade,
  number int not null,
  episode_count int not null default 0,
  premiered date,
  poster_url text,
  -- TVMaze's episodeOrder: the season's *planned* episode count, often known
  -- before every episode is listed (unlike episode_count, which only counts
  -- what's been listed so far). Null when TVMaze doesn't know it. Drives the
  -- Watch List's FINALE badge - see lib/data/finale.ts.
  episode_order int
);
create index seasons_show_id_idx on seasons(show_id);

create table episodes (
  id int primary key, -- TVMaze episode ID
  show_id int not null references shows(id) on delete cascade,
  season_id int not null references seasons(id) on delete cascade,
  season_number int not null,
  episode_number int, -- null for specials - TVMaze never numbers them
  name text not null,
  summary text,
  airdate date,
  runtime_minutes int,
  image_url text,
  -- TVMaze's episode "type": 'regular', 'significant_special', or
  -- 'insignificant_special' - both special types are treated identically
  -- everywhere in this app (excluded from Watch List/progress, shown in
  -- their own collapsed Specials section on Show Detail).
  type text not null default 'regular',
  tvmaze_updated_at timestamptz not null default now(),
  -- Per-episode IMDb id, which TVMaze doesn't provide - resolved lazily via
  -- TMDB the first time an episode is opened (see lib/data/imdb.ts) and
  -- cached here. imdb_checked_at records a lookup attempt even when it found
  -- nothing, so misses are retried on a delay rather than on every open.
  imdb_id text,
  imdb_checked_at timestamptz
);
create index episodes_show_id_idx on episodes(show_id);
create index episodes_season_id_idx on episodes(season_id);

create table cast_members (
  id bigserial primary key,
  show_id int not null references shows(id) on delete cascade,
  person_name text not null,
  character_name text not null,
  image_url text,
  sort_order int not null default 0
);
create index cast_members_show_id_idx on cast_members(show_id);

-- ── Per-user tracking data ─────────────────────────────────────────────────

create table tracked_shows (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  show_id int not null references shows(id) on delete cascade,
  added_at timestamptz not null default now(),
  removed_at timestamptz,
  rewatch_active boolean not null default false,
  unique (user_id, show_id)
);
create index tracked_shows_user_id_idx on tracked_shows(user_id);

create table watched_episodes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  episode_id int not null references episodes(id) on delete cascade,
  show_id int not null references shows(id) on delete cascade,
  watched_at timestamptz not null,
  watch_count int not null default 1,
  unique (user_id, episode_id)
);
create index watched_episodes_user_id_idx on watched_episodes(user_id);
create index watched_episodes_episode_id_idx on watched_episodes(episode_id);
create index watched_episodes_show_id_idx on watched_episodes(show_id);

create table user_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  theme text not null default 'system' check (theme in ('system', 'light', 'dark')),
  watched_section_days int not null default 60
);

-- ── Row-Level Security ──────────────────────────────────────────────────────
-- Shared metadata, cached from TVMaze. The refresh poller cron uses the
-- service_role key, which bypasses RLS; the app itself uses the policies below.

alter table shows enable row level security;
alter table seasons enable row level security;
alter table episodes enable row level security;
alter table cast_members enable row level security;

-- Authenticated users can read, add and update, not just read: the app
-- fetches+caches a show from TVMaze the first time any user tracks it, so the
-- cache-fill writes need to go through here. Deletes are deliberately not
-- allowed on shows/seasons/episodes: they would cascade into every user's
-- tracked_shows/watched_episodes, and the app never does them. cast_members
-- allows deletes because the app replaces a show's cast by delete + insert,
-- and nothing cascades from it. Sign-ups are turned off in Supabase Auth.
create policy "Authenticated users can read shows cache"
  on shows for select to authenticated using (true);
create policy "Authenticated users can add to shows cache"
  on shows for insert to authenticated with check (true);
create policy "Authenticated users can update shows cache"
  on shows for update to authenticated using (true) with check (true);
create policy "Authenticated users can read seasons cache"
  on seasons for select to authenticated using (true);
create policy "Authenticated users can add to seasons cache"
  on seasons for insert to authenticated with check (true);
create policy "Authenticated users can update seasons cache"
  on seasons for update to authenticated using (true) with check (true);
create policy "Authenticated users can read episodes cache"
  on episodes for select to authenticated using (true);
create policy "Authenticated users can add to episodes cache"
  on episodes for insert to authenticated with check (true);
create policy "Authenticated users can update episodes cache"
  on episodes for update to authenticated using (true) with check (true);
create policy "Authenticated users can read/write cast_members cache"
  on cast_members for all to authenticated using (true) with check (true);

-- Per-user tables: full CRUD, restricted to the owning user.

alter table tracked_shows enable row level security;
alter table watched_episodes enable row level security;
alter table user_settings enable row level security;

-- auth.uid() is wrapped in a scalar subquery so Postgres evaluates it once
-- per query (an initplan) instead of once per row scanned - matters once
-- watched_episodes/tracked_shows grow into the tens of thousands of rows.
create policy "Users manage their own tracked shows"
  on tracked_shows for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users manage their own watched episodes"
  on watched_episodes for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users manage their own settings"
  on user_settings for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- ── Migration: denormalize show_id onto watched_episodes ───────────────────
-- Run this once in the SQL Editor against the already-applied schema above
-- (which now has show_id inline for fresh installs). Without this, deleting/
-- querying a user's watched episodes by show requires first paginating
-- through `episodes` to resolve episode_id -> show_id - Supabase's default
-- 1000-row response cap silently truncated that lookup during the TV Time
-- "stopped" show cleanup and nearly left most of a user's rows undeleted.
alter table watched_episodes add column if not exists show_id int references shows(id) on delete cascade;

update watched_episodes we
set show_id = e.show_id
from episodes e
where e.id = we.episode_id and we.show_id is null;

alter table watched_episodes alter column show_id set not null;
create index if not exists watched_episodes_show_id_idx on watched_episodes(show_id);

-- ── Migration: TVMaze specials support on episodes ─────────────────────────
-- Run this once in the SQL Editor. TVMaze never numbers specials, and this
-- app treats both special types identically (excluded from Watch List and
-- progress, shown in their own collapsed Specials section on Show Detail).
alter table episodes alter column episode_number drop not null;
alter table episodes add column if not exists type text not null default 'regular';

-- ── Migration: show air time ────────────────────────────────────────────────
-- Run this once in the SQL Editor. Backfills lazily via ensureShowCached's
-- normal refresh cycle, not a bulk backfill - already-cached shows just show
-- no air time until their 7-day cache naturally goes stale (or sooner, if
-- retracked/revisited while stale).
alter table shows add column if not exists air_time text;

-- ── Migration: index tracked_shows' show_id foreign key ────────────────────
-- Run this once in the SQL Editor. Flagged by the Supabase performance
-- advisor as an unindexed foreign key (matters for cascade-delete lock scope
-- when a show row is ever deleted, even though normal query patterns filter
-- tracked_shows by user_id, not show_id).
create index if not exists tracked_shows_show_id_idx on tracked_shows(show_id);

-- ── Migration: rolling show refresh poller (pg_cron + pg_net + Edge Function) ─
-- Run this once in the SQL Editor (also requires deploying the
-- supabase/functions/refresh-shows Edge Function — see that file for the
-- job's own logic/scope notes). Schedules a rolling TVMaze refresh so new
-- episodes/season info surface for tracked shows without a user needing to
-- open the show first (PRD §4/§9.7). Runs every 5 minutes, each invocation
-- processing one small oldest-refreshed-first batch — not once nightly
-- processing everything in one call — because Supabase's free-plan Edge
-- Functions have a hard 150s wall-clock limit per invocation, confirmed by
-- hand to fail (WORKER_RESOURCE_LIMIT) once there were enough tracked shows
-- (689, in production) to need more than one batch.
--
-- The project URL and anon key used to authenticate the cron job's HTTP call
-- to the function are stored in Vault per Supabase's documented pattern
-- (docs/guides/functions/schedule-functions) rather than inlined in
-- cron.job's command text. The anon key isn't actually a secret — it already
-- ships in the frontend bundle — Vault here is just to avoid duplicating
-- project config inline.
create extension if not exists pg_cron;
create extension if not exists pg_net;

select vault.create_secret('https://hrxeqwpsyicvbnvswmxr.supabase.co', 'project_url');
select vault.create_secret('<anon key — see Settings > API in the Supabase dashboard>', 'anon_key');

-- Migration: cron secret. The anon key above is public, so on its own it would
-- let anyone run the scheduled functions. The timers also send this random
-- secret, and each function checks it with is_cron_secret before doing any
-- work. It's generated here and only ever lives in Vault.
select vault.create_secret(
  replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  'cron_secret',
  'Sent by the pg_cron timers so the scheduled Edge Functions can refuse anyone else'
)
where not exists (select 1 from vault.secrets where name = 'cron_secret');

create or replace function public.is_cron_secret(candidate text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from vault.decrypted_secrets
    where name = 'cron_secret' and decrypted_secret = candidate
  );
$$;
revoke execute on function public.is_cron_secret(text) from public, anon, authenticated;
grant execute on function public.is_cron_secret(text) to service_role;

select cron.schedule(
  'refresh-shows-poller',
  '*/5 * * * *',
  $$
  select net.http_post(
      url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/refresh-shows',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'anon_key'),
        'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')
      ),
      body := '{}'::jsonb,
      timeout_milliseconds := 120000
  ) as request_id;
  $$
);

-- ── Migration: refresh job run log + daily health email ────────────────────
-- Logs every refresh-shows invocation so the job's success/failure rate is
-- visible in Postgres, not just ephemeral Edge Function console logs (which
-- Supabase only retains briefly). A second Edge Function,
-- refresh-shows-report, reads the last 24h of rows once a day and emails a
-- summary via Resend — see that function for the report logic. This is
-- meant to be temporary scaffolding while confidence is being built that the
-- */5 * * * * refresh job runs reliably; can be torn down later without
-- affecting the refresh job itself.
create table refresh_job_runs (
  id bigserial primary key,
  ran_at timestamptz not null default now(),
  tracked_shows int not null,
  eligible int not null,
  batched int not null,
  refreshed int not null,
  failed int not null,
  errors jsonb not null default '{}',
  fatal_error text -- set instead of the above when the run failed before batching (e.g. DB query error)
);
create index refresh_job_runs_ran_at_idx on refresh_job_runs(ran_at);

-- RLS is enabled with no policies attached. Edge Functions use the
-- service_role key, which bypasses RLS regardless, so this is just about
-- locking the anon/authenticated roles out of the PostgREST endpoint - the
-- original "no RLS needed" reasoning here was wrong: with RLS *disabled*,
-- the table is also exposed to anon/authenticated via PostgREST, not just
-- to Edge Functions. Caught by Supabase's own security advisor.
alter table refresh_job_runs enable row level security;

-- refresh-shows-report also needs RESEND_API_KEY and REPORT_TO (the address the
-- email goes to) Edge Function secrets (`supabase secrets set NAME=...` or Dashboard > Edge Functions >
-- Secrets) — set as a function secret rather than a Vault entry like the
-- ones above because it's read via Deno.env.get, not a SQL query.

select cron.schedule(
  'daily-refresh-job-report',
  '0 13 * * *', -- ~6am Pacific (13:00 UTC; shifts an hour with DST) — adjust if you want a different local hour
  $$
  select net.http_post(
      url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/refresh-shows-report',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'anon_key'),
        'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')
      ),
      body := '{}'::jsonb,
      timeout_milliseconds := 30000
  ) as request_id;
  $$
);

-- ── Migration: backfill the missing show air_time column ───────────────────
-- The "Migration: show air time" block above (`alter table shows add column
-- if not exists air_time text;`) was written but never actually run against
-- production — discovered while testing the refresh job above, when every
-- refresh attempt failed with "Could not find the 'air_time' column of
-- 'shows' in the schema cache". This means the client's own
-- ensureShowCachedUncached upsert (lib/data/shows.ts) had been silently
-- failing the same way for any show whose 7-day cache TTL had expired.
-- Re-running that block (idempotent, `if not exists`) is the actual fix;
-- this entry just documents that it's now confirmed applied.

-- ── Migration: bug report submissions (rate limiting + audit) ──────────────
-- Backs the in-app bug report form (see tv-tracker-prd-addendum-bug-reporting.md).
-- The bug-report Edge Function reads this table to enforce a 5-per-hour-per-user
-- rate limit before creating a GitHub Issue, and writes a row per attempt
-- (successful or not) as an audit trail — same "log every attempt" habit as
-- refresh_job_runs above.
create table bug_report_submissions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  submitted_at timestamptz not null default now(),
  issue_number int,
  issue_url text,
  error text
);
create index bug_report_submissions_user_id_submitted_at_idx
  on bug_report_submissions(user_id, submitted_at);

-- RLS enabled, no policies - same reasoning and same fix as refresh_job_runs
-- above (only the bug-report Edge Function, via service_role, touches this
-- table; the point of enabling RLS is locking out anon/authenticated).
alter table bug_report_submissions enable row level security;

-- Follow-up: keep the report's own text (and captured context) on rows where
-- the GitHub call failed, so an expired GITHUB_TOKEN or GitHub outage doesn't
-- lose what the user wrote. Only populated alongside `error` - successful
-- submissions leave these null, since the GitHub issue is the real copy.
alter table bug_report_submissions add column description text;
alter table bug_report_submissions add column context jsonb;

-- The bug-report Edge Function also needs these secrets
-- (`supabase secrets set GITHUB_TOKEN=... GITHUB_REPO_OWNER=... GITHUB_REPO_NAME=...`
-- or Dashboard > Edge Functions > Secrets): GITHUB_TOKEN (fine-grained PAT,
-- Issues: Read and write only, scoped to the reports repo), GITHUB_REPO_OWNER,
-- GITHUB_REPO_NAME. Reports include the reporter's email, so that repo must be
-- a private one, separate from this one.

-- ── Migration: show-level rewatch epoch ─────────────────────────────────────
-- Replaces the never-used rewatch_active boolean with a real timestamp
-- boundary: non-null means "currently rewatching, starting at this instant."
-- Every place that reads watched_episodes for this show needs to treat a row
-- as watched only if its watched_at is on or after this boundary (when set) -
-- the row itself is never deleted or rewritten, so the Watched section's
-- history stays intact across a rewatch. No RLS policy change needed - covered
-- by the existing per-row tracked_shows policy.
alter table tracked_shows drop column if exists rewatch_active;
alter table tracked_shows add column if not exists rewatch_started_at timestamptz;

-- ── Profile stats ───────────────────────────────────────────────────────────
-- Aggregated server-side (rather than paging every watched_episodes row to the
-- browser) for the Settings page's metric cards. security invoker keeps RLS in
-- force, and everything is additionally scoped to auth.uid().
--   total_minutes: episode runtime (falling back to the show's average runtime,
--     then 0) x watch_count, so rewatches count again.
--   shows_finished: currently-tracked shows with every regular episode watched
--     (aired or not - same rule as Show Detail's "Watched" badge).
create or replace function get_watch_stats()
returns table (total_minutes bigint, episodes_watched bigint, shows_finished bigint)
language sql
stable
security invoker
set search_path = public
as $$
  select
    coalesce((
      select sum(coalesce(e.runtime_minutes, s.runtime_minutes, 0)::bigint * w.watch_count)
      from watched_episodes w
      join episodes e on e.id = w.episode_id
      join shows s on s.id = w.show_id
      where w.user_id = (select auth.uid())
    ), 0),
    (select count(*) from watched_episodes w where w.user_id = (select auth.uid())),
    (
      select count(*)
      from tracked_shows t
      where t.user_id = (select auth.uid())
        and t.removed_at is null
        and exists (select 1 from episodes e where e.show_id = t.show_id and e.type = 'regular')
        and not exists (
          select 1 from episodes e
          where e.show_id = t.show_id and e.type = 'regular'
            and not exists (
              select 1 from watched_episodes w
              where w.user_id = t.user_id and w.episode_id = e.id
            )
        )
    );
$$;

-- ── Migration: episode air timestamp ────────────────────────────────────────
-- TVMaze's airstamp (exact UTC air moment) so hasAired can tell an 8pm ET
-- episode hasn't aired yet at 9am on its airdate. Only stored when TVMaze has
-- a real airtime - without one it sends a placeholder noon UTC (see
-- toAirstampOrNull). Backfills via refresh-shows' normal rolling refresh;
-- until then (and for untracked shows until next cached) rows stay null and
-- fall back to date-only.
alter table episodes add column if not exists airstamp timestamptz;

-- ── Migration: schedule source comparison (temporary experiment) ────────────
-- Is TMDB more accurate than TVMaze for reality TV schedules? The
-- compare-schedule-sources Edge Function (see its header comment) records a
-- daily snapshot of each source's airdate for episodes near now, for every
-- tracked, not-ended show. Needs a TMDB_API_KEY Edge Function secret
-- (Dashboard > Edge Functions > Secrets) - same key as VITE_TMDB_API_KEY, and
-- that name is accepted too.
-- Tear down (cron job, function, view, both tables) once decided.
create table schedule_source_shows (
  show_id int primary key references shows(id) on delete cascade,
  tvmaze_type text, -- TVMaze show type: 'Reality', 'Scripted', 'Talk Show', ...
  tmdb_id int, -- null when TMDB had no match (retried weekly)
  resolved_at timestamptz not null default now(),
  last_captured_on date
);

create table schedule_source_snapshots (
  id bigserial primary key,
  captured_on date not null, -- UTC day
  show_id int not null references shows(id) on delete cascade,
  season_number int not null,
  episode_number int not null,
  tvmaze_episode_id int, -- null when only TMDB lists the episode
  tvmaze_airdate date,
  tmdb_airdate date,
  unique (show_id, season_number, episode_number, captured_on)
);

-- Edge Functions use service_role; RLS with no policies locks anon/authenticated out.
alter table schedule_source_shows enable row level security;
alter table schedule_source_snapshots enable row level security;

-- Scores every pre-air snapshot against the episode's settled airdate: what
-- the sources say in the last snapshot taken after it aired, when they agree
-- (or only one lists it). Episodes the sources still disagree on after airing
-- are left out here - check those by hand:
--   select * from schedule_source_snapshots where captured_on > greatest(tvmaze_airdate, tmdb_airdate)
--     and tvmaze_airdate is distinct from tmdb_airdate;
-- Typical question, e.g. accuracy a week out, by show type:
--   select tvmaze_type, avg(tvmaze_correct::int), avg(tmdb_correct::int), count(*)
--     from schedule_source_accuracy where days_before_air between 1 and 7 group by 1;
create view schedule_source_accuracy with (security_invoker = true) as
with latest_after_air as (
  select distinct on (show_id, season_number, episode_number)
    show_id, season_number, episode_number, tvmaze_airdate, tmdb_airdate
  from schedule_source_snapshots
  where captured_on > greatest(tvmaze_airdate, tmdb_airdate)
  order by show_id, season_number, episode_number, captured_on desc
),
settled as (
  select show_id, season_number, episode_number,
    case
      when tmdb_airdate is null or tvmaze_airdate = tmdb_airdate then tvmaze_airdate
      when tvmaze_airdate is null then tmdb_airdate
    end as settled_airdate
  from latest_after_air
)
select
  sh.name as show_name,
  m.tvmaze_type,
  p.show_id, p.season_number, p.episode_number,
  p.captured_on,
  st.settled_airdate,
  st.settled_airdate - p.captured_on as days_before_air,
  p.tvmaze_airdate, p.tmdb_airdate,
  p.tvmaze_airdate is not distinct from st.settled_airdate as tvmaze_correct,
  p.tmdb_airdate is not distinct from st.settled_airdate as tmdb_correct
from schedule_source_snapshots p
join settled st using (show_id, season_number, episode_number)
join shows sh on sh.id = p.show_id
left join schedule_source_shows m on m.show_id = p.show_id
where st.settled_airdate is not null and p.captured_on <= st.settled_airdate;

select cron.schedule(
  'compare-schedule-sources',
  '*/10 * * * *',
  $$
  select net.http_post(
      url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/compare-schedule-sources',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'anon_key'),
        'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')
      ),
      body := '{}'::jsonb,
      timeout_milliseconds := 120000
  ) as request_id;
  $$
);
