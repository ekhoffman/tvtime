// Daily health email for the refresh-shows job (see that function and
// supabase/schema.sql's "Migration: refresh job run log + daily health
// email" section). Reads the last 24h of refresh_job_runs rows and emails a
// summary via Resend so job failures/silence are visible without having to
// dig through Edge Function logs. Meant as temporary scaffolding while
// confidence is being built that the */5 * * * * refresh job runs reliably.
//
// ATTENTION NEEDED only fires on 3 consecutive unhealthy UTC days (see
// isUnhealthyDay/lastNDayHealth below) rather than any single bad day — a
// lone transient blip (e.g. one "JWT issued at future" run out of 288, seen
// 2026-08-28) shouldn't page anyone. The last-24h numbers are still shown in
// every email regardless of subject line, so nothing is hidden — just not
// escalated — until the pattern holds for 3 days running.
import { createClient } from "npm:@supabase/supabase-js@2";

const REPORT_FROM = "TV Tracker <onboarding@resend.dev>"; // Resend's shared sandbox sender — works without a verified domain
const DAY_MS = 24 * 60 * 60 * 1000;
const ATTENTION_STREAK_DAYS = 3;

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

type RunRow = {
  ran_at: string;
  tracked_shows: number | null;
  refreshed: number | null;
  failed: number | null;
  errors: Record<string, string> | null;
  fatal_error: string | null;
};

// UTC calendar-day key, e.g. "2026-08-28".
function dayKey(iso: string): string {
  return iso.slice(0, 10);
}

// A day counts as unhealthy if any run that day fatal-errored, any show-level
// failures happened, or (same "stalled" signal as the 24h check, just
// per-day) fewer than a third of the expected ~288 runs showed up at all.
function isUnhealthyDay(dayRuns: RunRow[]): boolean {
  if (dayRuns.length < 96) return true;
  return dayRuns.some((r) => r.fatal_error || (r.failed ?? 0) > 0);
}

// Walks back `n` full UTC calendar days from today (today itself excluded —
// it's always partial) and returns whether every one of them was unhealthy.
function lastNDaysUnhealthy(rows: RunRow[], n: number): boolean {
  const byDay = new Map<string, RunRow[]>();
  for (const r of rows) {
    const key = dayKey(r.ran_at);
    if (!byDay.has(key)) byDay.set(key, []);
    byDay.get(key)!.push(r);
  }
  const todayKey = dayKey(new Date().toISOString());
  for (let i = 1; i <= n; i++) {
    const key = dayKey(new Date(Date.now() - i * DAY_MS).toISOString());
    if (key === todayKey) continue; // shouldn't happen, guards against DAY_MS drift
    if (!isUnhealthyDay(byDay.get(key) ?? [])) return false;
  }
  return true;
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
  const resendApiKey = Deno.env.get("RESEND_API_KEY")!;
  const reportTo = Deno.env.get("REPORT_TO")!; // where the daily email goes

  const since = new Date(Date.now() - DAY_MS).toISOString();
  const { data: runs, error } = await supabase
    .from("refresh_job_runs")
    .select("ran_at, tracked_shows, refreshed, failed, errors, fatal_error")
    .gte("ran_at", since)
    .order("ran_at", { ascending: false });

  if (error) {
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }

  // Separate wider-window fetch to evaluate the 3-day streak without
  // changing what counts toward the "last 24h" numbers shown in the email.
  const sinceStreak = new Date(Date.now() - (ATTENTION_STREAK_DAYS + 1) * DAY_MS).toISOString();
  const { data: streakRuns, error: streakError } = await supabase
    .from("refresh_job_runs")
    .select("ran_at, tracked_shows, refreshed, failed, errors, fatal_error")
    .gte("ran_at", sinceStreak)
    .order("ran_at", { ascending: false });
  if (streakError) {
    return new Response(JSON.stringify({ error: streakError.message }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }

  const rows = runs ?? [];
  const totalRuns = rows.length;
  const fatalRuns = rows.filter((r) => r.fatal_error).length;
  const totalRefreshed = rows.reduce((sum, r) => sum + (r.refreshed ?? 0), 0);
  const totalFailed = rows.reduce((sum, r) => sum + (r.failed ?? 0), 0);
  const latestRunAt = rows[0]?.ran_at ?? null;
  const minutesSinceLastRun = latestRunAt ? Math.round((Date.now() - new Date(latestRunAt).getTime()) / 60_000) : null;
  // The cron fires every 5 minutes — anything past ~15 with no row means the
  // job isn't running at all, which the per-run failure counts above can't catch.
  const looksStalled = totalRuns === 0 || (minutesSinceLastRun !== null && minutesSinceLastRun > 15);
  const todayHasIssues = looksStalled || fatalRuns > 0 || totalFailed > 0;
  const attentionStreak = lastNDaysUnhealthy(streakRuns ?? [], ATTENTION_STREAK_DAYS);
  // Escalate only once today's numbers are bad AND the prior N days were too
  // — a single bad day (today's) never pages on its own.
  const needsAttention = todayHasIssues && attentionStreak;
  const healthy = !todayHasIssues;

  const subject = needsAttention
    ? `TV Tracker refresh job: ATTENTION NEEDED (unhealthy ${ATTENTION_STREAK_DAYS}+ days running)`
    : healthy
      ? `TV Tracker refresh job: healthy (${totalRuns} runs, ${totalRefreshed} shows refreshed)`
      : `TV Tracker refresh job: issues today (${fatalRuns} fatal, ${totalFailed} show failures) — not yet a ${ATTENTION_STREAK_DAYS}-day pattern`;

  const problemRows = rows.filter((r) => r.fatal_error || (r.failed ?? 0) > 0);
  const problemRowsHtml = problemRows
    .slice(0, 20)
    .map((r) => {
      const detail = r.fatal_error
        ? `fatal: ${escapeHtml(r.fatal_error)}`
        : Object.entries((r.errors as Record<string, string>) ?? {})
            .map(([showId, msg]) => `show ${showId}: ${escapeHtml(msg)}`)
            .join("<br>");
      return `<tr><td>${escapeHtml(r.ran_at)}</td><td>${detail}</td></tr>`;
    })
    .join("");

  const html = `
    <h2>${needsAttention ? "⚠️" : healthy ? "✅" : "🟡"} Refresh job — last 24h</h2>
    <p>
      Runs: ${totalRuns} (expected ~288 at the every-5-min schedule)<br>
      Last run: ${latestRunAt ? `${escapeHtml(latestRunAt)} (${minutesSinceLastRun} min ago)` : "never — job may not be scheduled"}<br>
      Shows refreshed: ${totalRefreshed}<br>
      Show-level failures: ${totalFailed}<br>
      Fatal (whole-run) failures: ${fatalRuns}
    </p>
    ${
      !healthy
        ? `<p>${
            needsAttention
              ? `<strong>This is day ${ATTENTION_STREAK_DAYS}+ of unhealthy runs in a row — this looks like a real, ongoing problem.</strong>`
              : `Today had issues, but the prior ${ATTENTION_STREAK_DAYS} day(s) looked healthy, so this isn't escalated yet — could still be a one-off (e.g. a transient "JWT issued at future" clock-skew blip). Escalates automatically if it recurs on ${ATTENTION_STREAK_DAYS} consecutive days.`
          }</p>`
        : ""
    }
    ${looksStalled ? `<p><strong>The job hasn't reported a run in over 15 minutes — check that the pg_cron schedule and Edge Function deploy are both still in place.</strong></p>` : ""}
    ${problemRowsHtml ? `<h3>Problem runs (up to 20)</h3><table border="1" cellpadding="6" cellspacing="0"><tr><th>Ran at</th><th>Error</th></tr>${problemRowsHtml}</table>` : ""}
  `;

  const emailRes = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${resendApiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: REPORT_FROM,
      to: [reportTo],
      subject,
      html,
    }),
  });

  if (!emailRes.ok) {
    const body = await emailRes.text();
    return new Response(JSON.stringify({ error: `Resend request failed (${emailRes.status}): ${body}` }), {
      status: 502,
      headers: { "Content-Type": "application/json" },
    });
  }

  return new Response(JSON.stringify({ sent: true, healthy, needsAttention, totalRuns, totalFailed, fatalRuns }), {
    headers: { "Content-Type": "application/json" },
  });
});
