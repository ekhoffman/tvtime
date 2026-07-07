"use client";

import { useEffect, useRef } from "react";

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

  // Replays the pop-in animation on every actual watched/unwatched flip (not
  // on unrelated re-renders where `filled` stays the same) so a plain
  // instant color swap doesn't make a tap feel like it hadn't registered.
  // Toggles the class off/on with a forced reflow in between, rather than
  // React-remounting this element via a `key` change (the first approach) -
  // that remount unmounted/reinserted a DOM node inside the Watch List's
  // scroll container on every toggle, which the browser's own automatic
  // scroll-anchoring (a feature separate from and unaware of this app's own
  // manual scroll-compensation logic in WatchListView) could react to by
  // adjusting scroll position - a very plausible cause of a reported "the
  // feed jumps" bug. Toggling a class in place never removes anything from
  // the DOM, so there's nothing for scroll anchoring to notice.
  const circleRef = useRef<HTMLSpanElement>(null);
  const prevFilled = useRef(filled);
  useEffect(() => {
    if (prevFilled.current === filled) return;
    prevFilled.current = filled;
    const el = circleRef.current;
    if (!el) return;
    el.classList.remove("animate-checkmark-pop");
    // Reading a layout property forces the browser to flush the class
    // removal above before the class is re-added below - without this, both
    // changes land in the same style recalculation and the browser never
    // "notices" the animation was removed and re-applied, so it wouldn't
    // replay.
    void el.offsetWidth;
    el.classList.add("animate-checkmark-pop");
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
        ref={circleRef}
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
