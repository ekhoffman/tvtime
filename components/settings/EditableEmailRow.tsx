"use client";

import { useState } from "react";
import { useUser } from "@/lib/state/UserProvider";

// Tap the email value to edit it inline; autosaves on blur/Enter rather than
// needing a separate Save button, since it's a single lightweight field.
// Escape reverts to the last saved value without committing the draft. Reads/
// writes the shared UserProvider (not local-only state) so the avatar's
// initial elsewhere in the app stays in sync with whatever's saved here.
export function EditableEmailRow({ isLast = false }: { isLast?: boolean }) {
  const { email, setEmail } = useUser();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(email);

  function startEditing() {
    setDraft(email);
    setEditing(true);
  }

  function commit() {
    const trimmed = draft.trim();
    if (trimmed) setEmail(trimmed);
    setEditing(false);
  }

  return (
    <div
      className="flex w-full items-center justify-between px-4 py-3.5"
      style={{ borderBottom: isLast ? "none" : "1px solid var(--color-divider)" }}
    >
      <span className="shrink-0 text-sm font-bold" style={{ color: "var(--color-text-primary)" }}>
        Email
      </span>
      {editing ? (
        <input
          type="email"
          value={draft}
          autoFocus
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
          className="text-sm font-semibold"
          style={{ color: "var(--color-text-secondary)" }}
        >
          {email}
        </button>
      )}
    </div>
  );
}
