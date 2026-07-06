"use client";

import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";

export type ActionSheetAction = {
  label: string;
  onClick: () => void;
  tone?: "accent" | "primary" | "destructive";
};

const TONE_COLOR: Record<NonNullable<ActionSheetAction["tone"]>, string> = {
  accent: "var(--color-accent)",
  primary: "var(--color-text-primary)",
  destructive: "var(--color-destructive)",
};

// The bottom action-sheet pattern shared by RewatchModal and OverflowMenu -
// scrim, a grouped card of actions (divided by borderBottom except the last),
// and a standalone Cancel button below.
export function ActionSheet({
  open,
  onClose,
  message,
  actions,
}: {
  open: boolean;
  onClose: () => void;
  /** Optional context line shown above the actions (e.g. a confirmation prompt). */
  message?: string;
  actions: ActionSheetAction[];
}) {
  const sheetRef = useRef<HTMLDivElement>(null);
  const previouslyFocused = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  // Same reasoning as BottomSheet: without moving focus into the sheet, the
  // element that triggered it keeps DOM focus underneath the scrim.
  useEffect(() => {
    if (!open) return;
    previouslyFocused.current = document.activeElement as HTMLElement | null;
    sheetRef.current?.focus();
    return () => previouslyFocused.current?.focus();
  }, [open]);

  if (!open) return null;

  return createPortal(
    <div className="fixed inset-0 z-50 flex flex-col justify-end p-3">
      <button
        type="button"
        aria-label="Dismiss"
        onClick={onClose}
        className="absolute inset-0 h-full w-full"
        style={{ background: "rgba(0,0,0,0.45)" }}
      />
      <div
        ref={sheetRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        className="relative flex flex-col gap-2 outline-none"
      >
        <div className="overflow-hidden rounded-card" style={{ background: "var(--color-card)" }}>
          {message && (
            <p
              className="border-b px-4 py-3.5 text-center text-[13px] font-semibold"
              style={{ color: "var(--color-text-secondary)", borderColor: "var(--color-divider)" }}
            >
              {message}
            </p>
          )}
          {actions.map((action, i) => (
            <button
              key={action.label}
              type="button"
              onClick={action.onClick}
              className={`w-full py-4 text-center text-[15px] font-bold ${
                i < actions.length - 1 ? "border-b" : ""
              }`}
              style={{ color: TONE_COLOR[action.tone ?? "primary"], borderColor: "var(--color-divider)" }}
            >
              {action.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={onClose}
          className="w-full rounded-card py-4 text-center text-[15px] font-extrabold"
          style={{ background: "var(--color-card)", color: "var(--color-accent)" }}
        >
          Cancel
        </button>
      </div>
    </div>,
    document.body
  );
}
