"use client";

import { Badge } from "@/components/ui/Badge";

// Shared between ShowHeader's full hero and its collapsed bar - both used to
// hand-keep an identical toggle badge in sync independently.
export function ShowStatusBadge({
  tracked,
  complete = false,
  onClick,
  buttonClassName = "",
  shadow = false,
}: {
  tracked: boolean;
  /** Tracked with nothing left to watch - swaps the label to the past-tense "Watched". */
  complete?: boolean;
  onClick: () => void;
  buttonClassName?: string;
  shadow?: boolean;
}) {
  return (
    <button type="button" onClick={onClick} className={buttonClassName}>
      <Badge variant={tracked ? "chip" : "neutral"} className={shadow ? "shadow-lg" : ""}>
        {tracked ? (complete ? "Watched" : "Watching") : "Not watching"}
      </Badge>
    </button>
  );
}
