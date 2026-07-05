// Same footprint as ShowCard - shown for the single frame between the
// server-rendered paint and WatchListView's mount effect scrolling to Watch
// Next, so that first frame never shows the top of the Watched section
// before jumping down (see WatchListView.tsx).
export function WatchListCardSkeleton() {
  return (
    <div className="mb-2 flex animate-pulse items-center gap-3 rounded-card p-2.5" style={{ background: "var(--color-card)" }}>
      <div className="h-20 w-14 shrink-0 rounded-thumb" style={{ background: "var(--color-bg)" }} />
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <div className="h-5 w-2/5 rounded-full" style={{ background: "var(--color-bg)" }} />
        <div className="h-3 w-1/4 rounded" style={{ background: "var(--color-bg)" }} />
        <div className="h-4 w-3/4 rounded" style={{ background: "var(--color-bg)" }} />
      </div>
      <div className="h-[30px] w-[30px] shrink-0 rounded-full" style={{ background: "var(--color-bg)" }} />
    </div>
  );
}
