export function PosterPlaceholder({
  label,
  tileSize = 14,
  className = "",
}: {
  /** small monospace caption, e.g. "POSTER" / "SHOW BACKDROP" / "EPISODE STILL" */
  label?: string;
  tileSize?: number;
  className?: string;
}) {
  return (
    <div
      className={`relative shrink-0 overflow-hidden ${className}`}
      style={{
        backgroundImage:
          "linear-gradient(135deg, var(--color-stripe-1) 25%, var(--color-stripe-2) 25%, var(--color-stripe-2) 50%, var(--color-stripe-1) 50%, var(--color-stripe-1) 75%, var(--color-stripe-2) 75%, var(--color-stripe-2) 100%)",
        backgroundSize: `${tileSize}px ${tileSize}px`,
      }}
    >
      {label && (
        <div className="absolute inset-0 flex items-center justify-center">
          <span
            className="rounded px-1.5 py-0.5 font-mono text-[6px] tracking-wide"
            style={{ color: "rgba(0,0,0,0.35)", background: "rgba(255,255,255,0.55)" }}
          >
            {label}
          </span>
        </div>
      )}
    </div>
  );
}
