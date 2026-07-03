"use client";

import { createPortal } from "react-dom";

export function RewatchModal({
  open,
  onClose,
  onRewatched,
  onMarkUnwatched,
}: {
  open: boolean;
  onClose: () => void;
  onRewatched: () => void;
  onMarkUnwatched: () => void;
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
            onClick={onRewatched}
            className="w-full border-b py-4 text-center text-[15px] font-bold"
            style={{ color: "var(--color-accent)", borderColor: "var(--color-divider)" }}
          >
            Rewatched
          </button>
          <button
            type="button"
            onClick={onMarkUnwatched}
            className="w-full py-4 text-center text-[15px] font-bold"
            style={{ color: "var(--color-text-primary)" }}
          >
            Mark Unwatched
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
