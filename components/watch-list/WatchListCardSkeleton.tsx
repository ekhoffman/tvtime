import { CardSkeleton } from "@/components/ui/CardSkeleton";

// Same footprint as ShowCard - shown for the single frame between the
// server-rendered paint and WatchListView's mount effect scrolling to Watch
// Next, so that first frame never shows the top of the Watched section
// before jumping down (see WatchListView.tsx).
export function WatchListCardSkeleton() {
  return (
    <CardSkeleton
      thumbClassName="h-20 w-14"
      barClassNames={["h-5 w-2/5 rounded-full", "h-3 w-1/4 rounded", "h-4 w-3/4 rounded"]}
      trailingClassName="h-[30px] w-[30px]"
    />
  );
}
