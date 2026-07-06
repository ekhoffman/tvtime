const MAX_VISIBLE_DOTS = 5;
// How many dots stay visible ahead of/behind the active one while the window
// is sliding (not anchored to either end) - half of MAX_VISIBLE_DOTS rounded
// down, so the active dot sits centered.
const EDGE_MARGIN = Math.floor(MAX_VISIBLE_DOTS / 2);

// Caps the dots at MAX_VISIBLE_DOTS regardless of how many episodes there
// are (a full-season or now full-series run can be dozens+) - the window
// slides to keep the active dot centered, anchoring to the start/end only
// once there aren't enough neighbors on that side to stay centered (e.g. on
// the last 3 episodes, the active dot has only 1-2 slots left to its right).
function getVisibleRange(count: number, activeIndex: number): { start: number; end: number } {
  if (count <= MAX_VISIBLE_DOTS) return { start: 0, end: count };
  let start = activeIndex - EDGE_MARGIN;
  start = Math.max(0, Math.min(start, count - MAX_VISIBLE_DOTS));
  return { start, end: start + MAX_VISIBLE_DOTS };
}

export function DotsCarousel({ count, activeIndex }: { count: number; activeIndex: number }) {
  const { start, end } = getVisibleRange(count, activeIndex);

  return (
    <div className="flex justify-center gap-1.5 pb-2.5">
      {Array.from({ length: end - start }).map((_, i) => {
        const index = start + i;
        const active = index === activeIndex;
        return (
          <div
            key={index}
            className="rounded-full"
            style={{
              width: active ? 6 : 5,
              height: active ? 6 : 5,
              background: "var(--color-accent)",
              opacity: active ? 1 : 0.3,
            }}
          />
        );
      })}
    </div>
  );
}
