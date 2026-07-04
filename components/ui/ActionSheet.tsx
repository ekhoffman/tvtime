"use client";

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
  actions,
}: {
  open: boolean;
  onClose: () => void;
  actions: ActionSheetAction[];
}) {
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
      <div className="relative flex flex-col gap-2">
        <div className="overflow-hidden rounded-card" style={{ background: "var(--color-card)" }}>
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
