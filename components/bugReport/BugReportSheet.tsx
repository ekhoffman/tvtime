"use client";

import { useState } from "react";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { createClient } from "@/lib/supabase/client";
import { buildBugReportPayload } from "@/lib/bugReport/context";
import { getReplayUrl } from "@/lib/posthog/client";

// Combines the addendum §3.2's two fields ("what went wrong" + optional
// "what were you trying to do") into the single open-ended textarea the
// design handoff (README.md's "Bug Report Form" section) settled on -
// server-side validation still enforces the addendum's 10-2000 char range
// (see supabase/functions/bug-report/index.ts).
const MIN_LENGTH = 10;
const MAX_LENGTH = 2000;

export function BugReportSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [description, setDescription] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [issueUrl, setIssueUrl] = useState<string | null>(null);

  function reset() {
    setDescription("");
    setPending(false);
    setError(null);
    setIssueUrl(null);
  }

  function handleClose() {
    reset();
    onClose();
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = description.trim();
    if (trimmed.length < MIN_LENGTH) {
      setError(`Add a bit more detail (at least ${MIN_LENGTH} characters).`);
      return;
    }

    setError(null);
    setPending(true);

    const context = buildBugReportPayload({
      env: import.meta.env.VITE_APP_ENV,
      commitSha: import.meta.env.VITE_COMMIT_SHA,
      replayUrl: getReplayUrl(),
    });

    const supabase = createClient();
    const { data, error: invokeError } = await supabase.functions.invoke("bug-report", {
      body: { description: trimmed, context },
    });
    setPending(false);

    if (invokeError || !data?.ok) {
      setError("Couldn't submit that report. Try again?");
      return;
    }
    setIssueUrl(data.issue_url);
  }

  return (
    <BottomSheet open={open} onClose={handleClose} heightPercent={60}>
      {issueUrl ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-4 px-5 text-center">
          <p className="text-[15px] font-bold" style={{ color: "var(--color-text-primary)" }}>
            Bug reported — thanks!
          </p>
          <a
            href={issueUrl}
            target="_blank"
            rel="noreferrer"
            className="text-[13px] font-semibold underline"
            style={{ color: "var(--color-accent)" }}
          >
            View the GitHub issue
          </a>
          <button
            type="button"
            onClick={handleClose}
            className="mt-2 rounded-full px-6 py-3 text-[14px] font-extrabold"
            style={{ background: "var(--color-pill)", color: "var(--color-text-primary)" }}
          >
            Done
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="flex flex-1 flex-col px-5 pb-6 pt-1">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-lg font-black" style={{ color: "var(--color-text-primary)" }}>
              Report a bug
            </h2>
            <button
              type="button"
              onClick={handleClose}
              aria-label="Dismiss"
              className="flex h-7 w-7 items-center justify-center rounded-full"
              style={{ background: "#8b8f9b" }}
            >
              <CloseIcon />
            </button>
          </div>

          <label className="mb-3 flex flex-col gap-1.5">
            <span className="text-[14px] font-bold leading-snug" style={{ color: "var(--color-text-primary)" }}>
              What were you trying to do? What went wrong? Or what do you wish the app could do?
            </span>
            <textarea
              value={description}
              autoFocus
              maxLength={MAX_LENGTH}
              placeholder="Type here…"
              aria-describedby={error ? "bug-report-error" : undefined}
              onChange={(e) => setDescription(e.target.value)}
              className="min-h-[140px] resize-none rounded-chip px-3.5 py-3 text-[14px] font-medium leading-relaxed outline-none"
              style={{ background: "var(--color-pill)", color: "var(--color-text-primary)" }}
            />
          </label>

          <p className="mb-4 text-[11px] font-semibold leading-relaxed" style={{ color: "var(--color-text-secondary)" }}>
            We'll automatically include the page you're on, your device info, and recent app activity to help track
            this down.
          </p>

          {error && (
            <p id="bug-report-error" role="alert" className="mb-3.5 text-[13px] font-semibold" style={{ color: "var(--color-destructive)" }}>
              {error}
            </p>
          )}

          <div className="mt-auto flex gap-2.5">
            <button
              type="button"
              onClick={handleClose}
              className="flex-1 rounded-full py-3.5 text-center text-[14px] font-extrabold"
              style={{ background: "var(--color-pill)", color: "var(--color-text-primary)" }}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={pending}
              className="flex-[2] rounded-full py-3.5 text-center text-[14px] font-extrabold text-white disabled:opacity-60"
              style={{ background: "var(--color-accent)" }}
            >
              {pending ? "Submitting…" : "Submit"}
            </button>
          </div>
        </form>
      )}
    </BottomSheet>
  );
}

function CloseIcon() {
  return (
    <svg width="11" height="11" viewBox="0 0 11 11">
      <path d="M1 1l9 9M10 1l-9 9" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}
