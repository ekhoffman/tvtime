"use client";

import { createPortal } from "react-dom";

export function OverflowMenu({
  open,
  onClose,
  tracked,
  onToggleTracked,
  onRemove,
}: {
  open: boolean;
  onClose: () => void;
  tracked: boolean;
  onToggleTracked: () => void;
  onRemove: () => void;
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
          <button
            type="button"
            onClick={onToggleTracked}
            className="w-full border-b py-4 text-center text-[15px] font-bold"
            style={{ color: "var(--color-accent)", borderColor: "var(--color-divider)" }}
          >
            {tracked ? "Stop Watching" : "Add to My Shows"}
          </button>
          <button
            type="button"
            onClick={onRemove}
            className="w-full py-4 text-center text-[15px] font-bold"
            style={{ color: "var(--color-destructive)" }}
          >
            Remove Show
          </button>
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
