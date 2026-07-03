"use client";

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
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      aria-pressed={filled}
      className="flex shrink-0 items-center justify-center rounded-full"
      style={{
        width: size,
        height: size,
        background: filled ? "var(--color-accent)" : "var(--color-neutral-check)",
      }}
    >
      <svg
        width={size * 0.46}
        height={size * 0.36}
        viewBox="0 0 14 11"
        fill="none"
      >
        <path
          d="M1 5.5L5 9.5L13 1.5"
          stroke="#fff"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </button>
  );
}
