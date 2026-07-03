"use client";

import { useEffect } from "react";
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
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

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
        className="absolute inset-x-0 bottom-0 flex flex-col overflow-hidden rounded-t-[28px] shadow-2xl"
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
