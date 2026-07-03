type BadgeVariant = "chip" | "accent-soft" | "accent" | "neutral" | "outline" | "scrim" | "glass";

const VARIANT_STYLE: Record<BadgeVariant, React.CSSProperties> = {
  chip: { background: "var(--color-chip-bg)", color: "var(--color-chip-text)" },
  "accent-soft": { background: "var(--color-accent-soft)", color: "var(--color-accent)" },
  accent: { background: "var(--color-accent)", color: "#fff" },
  // Flat, theme-independent fill for "not yet done" indicators - a translucent
  // glass blend here reads fine over a dark background but washes out to
  // nearly invisible over light theme's light page background, so it has to
  // be a solid color rather than a blend.
  neutral: { background: "var(--color-neutral-check)", color: "#fff" },
  outline: {
    background: "var(--color-bg)",
    color: "var(--color-accent)",
    border: "1.5px solid var(--color-accent)",
  },
  scrim: {
    background: "var(--color-scrim)",
    color: "#fff",
    backdropFilter: "blur(6px)",
    WebkitBackdropFilter: "blur(6px)",
  },
  // Translucent white pill for badges overlaid on a photo (e.g. the show name
  // on the Episode Sheet's header image) - lighter tint than `scrim`, which is
  // for the dark legibility scrim used elsewhere over photos.
  glass: {
    background: "rgba(255,255,255,0.18)",
    color: "#fff",
    backdropFilter: "blur(6px)",
    WebkitBackdropFilter: "blur(6px)",
  },
};

export function Badge({
  children,
  variant = "chip",
  uppercase = false,
  bold = true,
  className = "",
}: {
  children: React.ReactNode;
  variant?: BadgeVariant;
  uppercase?: boolean;
  bold?: boolean;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs leading-none ${
        bold ? "font-extrabold" : "font-bold"
      } ${uppercase ? "uppercase tracking-wide" : ""} ${className}`}
      style={VARIANT_STYLE[variant]}
    >
      {children}
    </span>
  );
}
