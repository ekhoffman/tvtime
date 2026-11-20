// In-app bug report submission (see tv-tracker-prd-addendum-bug-reporting.md).
// Invoked directly from the authenticated browser via
// supabase.functions.invoke("bug-report", { body }) — unlike refresh-shows /
// refresh-shows-report (both cron-only, service-role Bearer tokens), this
// function is called with the signed-in user's own session JWT, so it has to
// validate that JWT itself before doing anything. See supabase/schema.sql's
// "Migration: bug report submissions" section for the audit/rate-limit table
// this reads and writes, and the GITHUB_TOKEN/GITHUB_REPO_OWNER/
// GITHUB_REPO_NAME secrets it needs.
import { createClient } from "npm:@supabase/supabase-js@2";
import { buildIssueTitle } from "./issue-title.ts";

const RATE_LIMIT_MAX = 5;
const RATE_LIMIT_WINDOW_MS = 60 * 60 * 1000;
const DESCRIPTION_MIN = 10;
const DESCRIPTION_MAX = 2000;

interface BugReportBody {
  description?: string;
  context?: Record<string, unknown>;
}

// Unlike refresh-shows / refresh-shows-report (invoked server-side by cron,
// never by a browser), this function is called directly from the app via
// supabase.functions.invoke(), which is a real cross-origin fetch from
// tvtimetravel.wyelark.com to the *.supabase.co function URL. Without these
// headers the browser's CORS preflight (OPTIONS) gets no
// Access-Control-Allow-Origin back and blocks the request before it ever
// reaches the POST handler below.
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...corsHeaders },
  });
}

function buildIssueBody(params: {
  description: string;
  email: string;
  userId: string;
  context: Record<string, unknown> | undefined;
}): string {
  const { description, email, userId, context } = params;
  const ctx = context ?? {};
  const replayUrl = typeof ctx.replayUrl === "string" ? ctx.replayUrl : null;

  return `## Description
${description}

---

## Context

| Field | Value |
|---|---|
| User | ${email} (\`${userId}\`) |
| Environment | ${typeof ctx.env === "string" ? ctx.env : "_unknown_"} |
| Timestamp | ${new Date().toISOString()} |
| URL | ${typeof ctx.url === "string" ? ctx.url : "_unknown_"} |
| App version | ${typeof ctx.commitSha === "string" ? `\`${ctx.commitSha}\`` : "_unknown_"} |
| Viewport | ${typeof ctx.viewport === "string" ? ctx.viewport : "_unknown_"} |
| User agent | \`${typeof ctx.userAgent === "string" ? ctx.userAgent : "_unknown_"}\` |

## Session Replay
${replayUrl ? `🎥 [View PostHog session replay](${replayUrl})` : "_Not available_"}

<details>
<summary><strong>🪲 Debug context (auto-captured)</strong></summary>

\`\`\`json
${JSON.stringify(ctx, null, 2).slice(0, 20000)}
\`\`\`

</details>
`;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  const authHeader = req.headers.get("Authorization");
  if (!authHeader) return jsonResponse({ error: "Missing Authorization header" }, 401);

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;

  // User-scoped client, just to validate the caller's JWT and read who they
  // are — every other operation below (rate-limit check, audit insert) uses
  // the service-role client so it isn't subject to bug_report_submissions
  // having no RLS policies of its own.
  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authHeader } },
  });
  const {
    data: { user },
    error: userError,
  } = await userClient.auth.getUser();
  if (userError || !user) return jsonResponse({ error: "Invalid or expired session" }, 401);

  const supabase = createClient(supabaseUrl, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  const since = new Date(Date.now() - RATE_LIMIT_WINDOW_MS).toISOString();
  const { count, error: rateLimitError } = await supabase
    .from("bug_report_submissions")
    .select("id", { count: "exact", head: true })
    .eq("user_id", user.id)
    .gte("submitted_at", since);
  if (rateLimitError) return jsonResponse({ error: rateLimitError.message }, 500);
  if ((count ?? 0) >= RATE_LIMIT_MAX) {
    return jsonResponse({ error: "You've hit the bug report limit for this hour. Try again later." }, 429);
  }

  const body: BugReportBody = await req.json().catch(() => ({}));
  const description = (body.description ?? "").trim();

  if (description.length < DESCRIPTION_MIN || description.length > DESCRIPTION_MAX) {
    return jsonResponse(
      { error: `Description must be between ${DESCRIPTION_MIN} and ${DESCRIPTION_MAX} characters.` },
      400
    );
  }

  const owner = Deno.env.get("GITHUB_REPO_OWNER")!;
  const repo = Deno.env.get("GITHUB_REPO_NAME")!;
  const githubToken = Deno.env.get("GITHUB_TOKEN")!;

  const title = buildIssueTitle(description);
  const issueBody = buildIssueBody({
    description,
    email: user.email ?? "unknown",
    userId: user.id,
    context: body.context,
  });

  const githubRes = await fetch(`https://api.github.com/repos/${owner}/${repo}/issues`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${githubToken}`,
      Accept: "application/vnd.github+json",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ title, body: issueBody, labels: ["bug", "user-reported"] }),
  });

  if (!githubRes.ok) {
    const errorText = await githubRes.text();
    // Keep the report itself on failure - otherwise a GitHub outage or an
    // expired GITHUB_TOKEN (which silently ate two reports in Nov 2026)
    // loses what the user wrote. Successful reports don't store it: the
    // GitHub issue is already the durable copy.
    await supabase.from("bug_report_submissions").insert({
      user_id: user.id,
      error: `GitHub API ${githubRes.status}: ${errorText.slice(0, 500)}`,
      description,
      context: body.context ?? null,
    });
    return jsonResponse({ error: "Failed to create GitHub issue" }, 502);
  }

  const issue = await githubRes.json();
  await supabase.from("bug_report_submissions").insert({
    user_id: user.id,
    issue_number: issue.number,
    issue_url: issue.html_url,
  });

  return jsonResponse({ ok: true, issue_number: issue.number, issue_url: issue.html_url });
});
