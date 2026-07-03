"use client";

import Link from "next/link";
import { CircleIconButton } from "@/components/ui/CircleIconButton";
import { EpisodeSheetContent } from "./EpisodeSheetContent";
import type { EpisodeDetail } from "@/lib/data/types";

export function EpisodeFullPage({ episode }: { episode: EpisodeDetail }) {
  return (
    <div className="relative flex h-full flex-col" style={{ background: "var(--color-card)" }}>
      <Link href="/" aria-label="Back to Watch List" className="absolute left-3 top-3 z-10">
        <CircleIconButton size={34}>
          <svg width="9" height="15" viewBox="0 0 9 15">
            <path d="M8 1L1 7.5L8 14" stroke="#fff" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </CircleIconButton>
      </Link>
      <EpisodeSheetContent episode={episode} />
    </div>
  );
}
