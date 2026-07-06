// Shared pulsing placeholder shape used by SearchResultSkeleton and
// WatchListCardSkeleton - thumb + a stack of text bars + a trailing pill/
// circle, each sized differently per caller.
export function CardSkeleton({
  thumbClassName,
  barClassNames,
  trailingClassName,
}: {
  thumbClassName: string;
  barClassNames: string[];
  trailingClassName: string;
}) {
  return (
    <div className="mb-2 flex animate-pulse items-center gap-3 rounded-card p-2.5" style={{ background: "var(--color-card)" }}>
      <div className={`shrink-0 rounded-thumb ${thumbClassName}`} style={{ background: "var(--color-bg)" }} />
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        {barClassNames.map((className, i) => (
          <div key={i} className={className} style={{ background: "var(--color-bg)" }} />
        ))}
      </div>
      <div className={`shrink-0 rounded-full ${trailingClassName}`} style={{ background: "var(--color-bg)" }} />
    </div>
  );
}
