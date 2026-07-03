"use client";

import Link from "next/link";
import { PosterPlaceholder } from "@/components/ui/PosterPlaceholder";
import type { SearchResult } from "@/lib/data/types";

export function SearchResultRow({
  result,
  onTrack,
}: {
  result: SearchResult;
  onTrack: () => void;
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
        <PosterPlaceholder label="POSTER" className="h-[74px] w-[52px] rounded-thumb" />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="truncate text-[15px] font-extrabold" style={{ color: "var(--color-text-primary)" }}>
            {result.name}
          </span>
          <span className="text-xs font-semibold" style={{ color: "var(--color-text-secondary)" }}>
            {result.year} &middot; {result.network}
          </span>
        </div>
      </Link>
      <button
        type="button"
        onClick={onTrack}
        disabled={result.tracked}
        className="flex shrink-0 items-center gap-1 rounded-full px-3 py-2"
        style={{
          background: result.tracked ? "var(--color-pill)" : "var(--color-accent)",
          color: result.tracked ? "var(--color-chip-text)" : "#fff",
        }}
      >
        {!result.tracked && (
          <svg width="11" height="11" viewBox="0 0 11 11">
            <path d="M5.5 1v9M1 5.5h9" stroke="#fff" strokeWidth="1.8" fill="none" strokeLinecap="round" />
          </svg>
        )}
        <span className="text-xs font-extrabold">{result.tracked ? "Tracked" : "Track"}</span>
      </button>
    </div>
  );
}
