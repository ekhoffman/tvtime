type BadgeVariant = "chip" | "accent-soft" | "accent" | "neutral";

const VARIANT_STYLE: Record<BadgeVariant, React.CSSProperties> = {
  chip: { background: "var(--color-chip-bg)", color: "var(--color-chip-text)" },
  "accent-soft": { background: "var(--color-accent-soft)", color: "var(--color-accent)" },
  accent: { background: "var(--color-accent)", color: "#fff" },
  // Flat, theme-independent fill for "not yet done" indicators - a translucent
  // glass blend here reads fine over a dark background but washes out to
  // nearly invisible over light theme's light page background, so it has to
  // be a solid color rather than a blend.
  neutral: { background: "var(--color-neutral-check)", color: "#fff" },
};

export function Badge({
  children,
  variant = "chip",
  uppercase = false,
  className = "",
}: {
  children: React.ReactNode;
  variant?: BadgeVariant;
  uppercase?: boolean;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-extrabold leading-none ${
        uppercase ? "uppercase tracking-wide" : ""
      } ${className}`}
      style={VARIANT_STYLE[variant]}
    >
      {children}
    </span>
  );
}
