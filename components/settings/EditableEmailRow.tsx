"use client";

import { useState } from "react";
import { useUser } from "@/lib/state/UserProvider";
import { createClient } from "@/lib/supabase/client";

// Tap the email value to edit it inline; autosaves on blur/Enter rather than
// needing a separate Save button, since it's a single lightweight field.
// Escape reverts to the last saved value without committing the draft.
// Supabase requires confirming an email change via a link sent to the new
// address before it takes effect, so the displayed email isn't updated
// optimistically. Instead this shows a persistent "pending" line — sourced
// from Supabase's own `new_email` field (via UserProvider) so it survives a
// reload and isn't just a one-off toast that vanishes and leaves the row
// looking unchanged, which is misleading while a confirmation is in flight.
export function EditableEmailRow({ isLast = false }: { isLast?: boolean }) {
  const { email, pendingEmail: initialPendingEmail } = useUser();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(email);
  const [pendingEmail, setPendingEmail] = useState(initialPendingEmail);
  const [error, setError] = useState<string | null>(null);

  function startEditing() {
    setDraft(email);
    setError(null);
    setEditing(true);
  }

  async function commit() {
    const trimmed = draft.trim();
    setEditing(false);

    if (!trimmed || trimmed === email) return;

    const supabase = createClient();
    const { data, error: updateError } = await supabase.auth.updateUser({ email: trimmed });

    if (updateError) {
      setError(updateError.message);
    } else {
      setError(null);
      setPendingEmail(data.user?.new_email ?? trimmed);
    }
  }

  return (
    <div
      className="flex w-full flex-col gap-1 px-4 py-3.5"
      style={{ borderBottom: isLast ? "none" : "1px solid var(--color-divider)" }}
    >
      <div className="flex items-center justify-between">
        <label htmlFor="email-input" className="shrink-0 text-sm font-bold" style={{ color: "var(--color-text-primary)" }}>
          Email
        </label>
        {editing ? (
          <input
            id="email-input"
            type="email"
            value={draft}
            autoFocus
            autoComplete="email"
            aria-describedby={error ? "email-error" : undefined}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commit}
            onKeyDown={(e) => {
              if (e.key === "Enter") e.currentTarget.blur();
              if (e.key === "Escape") {
                setDraft(email);
                setEditing(false);
              }
            }}
            className="ml-3 min-w-0 flex-1 bg-transparent text-left text-sm font-semibold outline-none"
            style={{ color: "var(--color-text-primary)" }}
          />
        ) : (
          <button
            type="button"
            onClick={startEditing}
            className="ml-3 min-w-0 flex-1 truncate text-right text-sm font-semibold"
            style={{ color: "var(--color-text-secondary)" }}
          >
            {email}
          </button>
        )}
      </div>
      {error && (
        <span id="email-error" role="alert" className="text-right text-xs font-semibold" style={{ color: "var(--color-destructive)" }}>
          {error}
        </span>
      )}
      {!error && pendingEmail && (
        <span className="text-right text-xs font-semibold" style={{ color: "var(--color-text-secondary)" }}>
          Pending confirmation: {pendingEmail}
        </span>
      )}
    </div>
  );
}
