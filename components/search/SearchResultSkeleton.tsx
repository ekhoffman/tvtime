// Shown while a debounced search query is in flight - same shape as
// SearchResultRow so the layout doesn't jump once real results arrive.
export function SearchResultSkeleton() {
  return (
    <div className="mb-2 flex animate-pulse items-center gap-3 rounded-card p-2.5" style={{ background: "var(--color-card)" }}>
      <div className="h-[74px] w-[52px] shrink-0 rounded-thumb" style={{ background: "var(--color-bg)" }} />
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <div className="h-4 w-2/3 rounded" style={{ background: "var(--color-bg)" }} />
        <div className="h-3 w-1/3 rounded" style={{ background: "var(--color-bg)" }} />
      </div>
      <div className="h-7 w-16 shrink-0 rounded-full" style={{ background: "var(--color-bg)" }} />
    </div>
  );
}
