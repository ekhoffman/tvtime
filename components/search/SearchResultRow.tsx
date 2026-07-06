"use client";

import Link from "next/link";
import { Badge } from "@/components/ui/Badge";
import { Poster } from "@/components/ui/Poster";
import type { SearchResult } from "@/lib/data/types";

// Same Watching/Watched/Not watching toggle language as ShowStatusBadge on
// Show Detail - "Watch" is this row's call-to-action verb for the untracked
// state, matching that badge's already-tracked "Watching"/"Watched" label
// once tapped.
export function SearchResultRow({
  result,
  complete = false,
  onToggleTracked,
}: {
  result: SearchResult;
  /** Tracked with nothing left to watch - swaps the label to the past-tense "Watched". */
  complete?: boolean;
  onToggleTracked: () => void;
}) {
  return (
    <div
      className="mb-2 flex items-center gap-3 rounded-card p-2.5"
      style={{ background: "var(--color-card)" }}
    >
      <Link
        href={result.tracked ? `/show/${result.id}/episodes` : `/show/${result.id}`}
        className="flex min-w-0 flex-1 items-center gap-3"
      >
        <Poster
          src={result.posterUrl}
          alt={result.name}
          label="POSTER"
          className="h-[74px] w-[52px] rounded-thumb"
          sizes="52px"
        />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="min-w-0 truncate text-[15px] font-extrabold" style={{ color: "var(--color-text-primary)" }}>
            {result.name}
          </span>
          <span className="text-xs font-semibold" style={{ color: "var(--color-text-secondary)" }}>
            {result.year} &middot; {result.network}
          </span>
        </div>
      </Link>
      <button type="button" onClick={onToggleTracked} className="shrink-0">
        <Badge variant={result.tracked ? "chip" : "accent"} className="gap-1">
          {!result.tracked && (
            <svg width="11" height="11" viewBox="0 0 11 11">
              <path d="M5.5 1v9M1 5.5h9" stroke="#fff" strokeWidth="1.8" fill="none" strokeLinecap="round" />
            </svg>
          )}
          {result.tracked ? (complete ? "Watched" : "Watching") : "Watch"}
        </Badge>
      </button>
    </div>
  );
}
