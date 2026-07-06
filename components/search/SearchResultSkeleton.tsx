import { CardSkeleton } from "@/components/ui/CardSkeleton";

// Shown while a debounced search query is in flight - same shape as
// SearchResultRow so the layout doesn't jump once real results arrive.
export function SearchResultSkeleton() {
  return (
    <CardSkeleton
      thumbClassName="h-[74px] w-[52px]"
      barClassNames={["h-4 w-2/3 rounded", "h-3 w-1/3 rounded"]}
      trailingClassName="h-7 w-16"
    />
  );
}
