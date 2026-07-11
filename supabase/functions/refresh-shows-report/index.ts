// Daily health email for the refresh-shows job (see that function and
// supabase/schema.sql's "Migration: refresh job run log + daily health
// email" section). Reads the last 24h of refresh_job_runs rows and emails a
// summary via Resend so job failures/silence are visible without having to
// dig through Edge Function logs. Meant as temporary scaffolding while
// confidence is being built that the */5 * * * * refresh job runs reliably.
import { createClient } from "npm:@supabase/supabase-js@2";

const REPORT_TO = "you@example.com";
const REPORT_FROM = "TV Tracker <onboarding@resend.dev>"; // Resend's shared sandbox sender — works without a verified domain
const DAY_MS = 24 * 60 * 60 * 1000;

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

Deno.serve(async () => {
  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );
  const resendApiKey = Deno.env.get("RESEND_API_KEY")!;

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
  const healthy = !looksStalled && fatalRuns === 0 && totalFailed === 0;

  const subject = healthy
    ? `TV Tracker refresh job: healthy (${totalRuns} runs, ${totalRefreshed} shows refreshed)`
    : `TV Tracker refresh job: ATTENTION NEEDED (${fatalRuns} fatal, ${totalFailed} show failures)`;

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
    <h2>${healthy ? "✅" : "⚠️"} Refresh job — last 24h</h2>
    <p>
      Runs: ${totalRuns} (expected ~288 at the every-5-min schedule)<br>
      Last run: ${latestRunAt ? `${escapeHtml(latestRunAt)} (${minutesSinceLastRun} min ago)` : "never — job may not be scheduled"}<br>
      Shows refreshed: ${totalRefreshed}<br>
      Show-level failures: ${totalFailed}<br>
      Fatal (whole-run) failures: ${fatalRuns}
    </p>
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
      to: [REPORT_TO],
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

  return new Response(JSON.stringify({ sent: true, healthy, totalRuns, totalFailed, fatalRuns }), {
    headers: { "Content-Type": "application/json" },
  });
});
