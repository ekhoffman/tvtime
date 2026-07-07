"use client";

import { useEffect, useRef, useState } from "react";

type CheckmarkSize = 26 | 30 | 34 | 36 | 42;

const STROKE_BY_SIZE: Record<CheckmarkSize, number> = {
  26: 2.4,
  30: 2.2,
  34: 2.2,
  36: 2.2,
  42: 2.4,
};

export function Checkmark({
  filled,
  size = 30,
  onClick,
  label = "Mark watched",
}: {
  /** true = "done" state (theme accent fill); false = neutral gray, never a bare outline. */
  filled: boolean;
  size?: CheckmarkSize;
  onClick?: () => void;
  label?: string;
}) {
  const stroke = STROKE_BY_SIZE[size];

  // Re-keys the filled circle below on every actual watched/unwatched flip
  // (not on unrelated re-renders where `filled` stays the same) so its
  // pop-in animation replays each time, instead of only ever running once
  // on mount - a plain instant color swap made a tap feel like it hadn't
  // registered.
  const [pulse, setPulse] = useState(0);
  const prevFilled = useRef(filled);
  useEffect(() => {
    if (prevFilled.current !== filled) {
      prevFilled.current = filled;
      setPulse((n) => n + 1);
    }
  }, [filled]);

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      aria-pressed={filled}
      // Scales down on press for immediate tactile feedback the instant a
      // finger lands, ahead of/independent from the pop animation below
      // (which only plays once the click actually registers on release).
      className="flex shrink-0 items-center justify-center rounded-full transition-transform duration-150 active:scale-90"
      style={{ width: size, height: size }}
    >
      <span
        key={pulse}
        className="animate-checkmark-pop flex items-center justify-center rounded-full transition-colors duration-200"
        style={{
          width: size,
          height: size,
          background: filled ? "var(--color-accent)" : "var(--color-neutral-check)",
        }}
      >
        <svg width={size * 0.46} height={size * 0.36} viewBox="0 0 14 11" fill="none">
          <path
            d="M1 5.5L5 9.5L13 1.5"
            stroke="#fff"
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
    </button>
  );
}
