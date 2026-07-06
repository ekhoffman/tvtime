"use client";

import { useState } from "react";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { createClient } from "@/lib/supabase/client";

// Supabase's session-based updateUser doesn't need the current password - the
// active signed-in session is itself the authorization, same as the email
// change flow (EditableEmailRow) already relies on.
export function ChangePasswordModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  function reset() {
    setPassword("");
    setConfirmPassword("");
    setError(null);
    setPending(false);
  }

  function handleClose() {
    reset();
    onClose();
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (password !== confirmPassword) {
      setError("Passwords don't match.");
      return;
    }

    setError(null);
    setPending(true);
    const supabase = createClient();
    const { error: updateError } = await supabase.auth.updateUser({ password });
    setPending(false);

    if (updateError) {
      setError(updateError.message);
      return;
    }
    handleClose();
  }

  return (
    <BottomSheet open={open} onClose={handleClose} heightPercent={46}>
      <form onSubmit={handleSubmit} className="flex flex-1 flex-col px-5 pb-6 pt-1">
        <h2 className="mb-4 text-lg font-black" style={{ color: "var(--color-text-primary)" }}>
          Change Password
        </h2>

        <label className="mb-3.5 flex flex-col gap-1">
          <span className="text-xs font-bold" style={{ color: "var(--color-text-secondary)" }}>
            New Password
          </span>
          <input
            type="password"
            value={password}
            autoFocus
            autoComplete="new-password"
            aria-describedby={error ? "change-password-error" : undefined}
            onChange={(e) => setPassword(e.target.value)}
            className="rounded-chip px-4 py-3.5 text-[15px] font-bold tracking-widest outline-none"
            style={{ background: "var(--color-bg)", color: "var(--color-text-primary)" }}
          />
        </label>

        <label className="mb-5.5 flex flex-col gap-1">
          <span className="text-xs font-bold" style={{ color: "var(--color-text-secondary)" }}>
            Confirm Password
          </span>
          <input
            type="password"
            value={confirmPassword}
            autoComplete="new-password"
            aria-describedby={error ? "change-password-error" : undefined}
            onChange={(e) => setConfirmPassword(e.target.value)}
            className="rounded-chip px-4 py-3.5 text-[15px] font-bold tracking-widest outline-none"
            style={{ background: "var(--color-bg)", color: "var(--color-text-primary)" }}
          />
        </label>

        {error && (
          <p id="change-password-error" role="alert" className="mb-3.5 text-[13px] font-semibold" style={{ color: "var(--color-destructive)" }}>
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={pending}
          className="mt-auto rounded-full py-3.5 text-center text-[15px] font-extrabold text-white disabled:opacity-60"
          style={{ background: "var(--color-accent)" }}
        >
          {pending ? "Saving…" : "Save Password"}
        </button>
      </form>
    </BottomSheet>
  );
}
