"use client";

import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";

export function BottomSheet({
  open,
  onClose,
  heightPercent = 72,
  children,
}: {
  open: boolean;
  onClose: () => void;
  heightPercent?: number;
  children: React.ReactNode;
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

  // Moves focus into the sheet while it's open, and back to whatever
  // triggered it once closed. Without this, the element clicked to open the
  // sheet (e.g. a Watch List card) keeps DOM focus underneath the overlay -
  // pressing the arrow keys for the Episode Sheet's own prev/next navigation
  // is still a keyboard interaction, so the browser reactivates a visible
  // focus ring around that background element even though it's not what the
  // key press was meant for.
  useEffect(() => {
    if (!open) return;
    previouslyFocused.current = document.activeElement as HTMLElement | null;
    sheetRef.current?.focus();
    return () => previouslyFocused.current?.focus();
  }, [open]);

  if (!open) return null;

  return createPortal(
    <div className="fixed inset-0 z-50">
      <button
        type="button"
        aria-label="Dismiss"
        onClick={onClose}
        className="absolute inset-0 h-full w-full"
        style={{ background: "rgba(0,0,0,0.45)", backdropFilter: "blur(2px)" }}
      />
      <div
        ref={sheetRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        className="absolute inset-x-0 bottom-0 flex flex-col overflow-hidden rounded-t-[28px] shadow-2xl outline-none"
        style={{ height: `${heightPercent}%`, background: "var(--color-card)" }}
      >
        <div className="flex shrink-0 justify-center pb-1.5 pt-2.5">
          <div
            className="h-[5px] w-10 rounded-full opacity-40"
            style={{ background: "var(--color-text-secondary)" }}
          />
        </div>
        {children}
      </div>
    </div>,
    document.body
  );
}
