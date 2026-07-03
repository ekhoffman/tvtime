export function ProgressBar({
  percent,
  thickness = 6,
  className = "",
}: {
  percent: number;
  thickness?: number;
  className?: string;
}) {
  const clamped = Math.max(0, Math.min(100, percent));
  return (
    <div
      className={`w-full overflow-hidden rounded-full ${className}`}
      style={{ height: thickness, background: "var(--color-pill)" }}
    >
      <div
        className="h-full rounded-full"
        style={{ width: `${clamped}%`, background: "var(--color-accent)" }}
      />
    </div>
  );
}
