"use client";

import Link from "next/link";

// Shared between ShowHeader's full hero and its collapsed bar - both used to
// hand-keep an identical ABOUT/EPISODES row in sync independently, differing
// only in size/spacing (`compact`) between the two call sites.
export function ShowTabs({
  showId,
  isEpisodesTab,
  compact = false,
}: {
  showId: number;
  isEpisodesTab: boolean;
  compact?: boolean;
}) {
  const linkClassName = `flex-1 text-center font-extrabold tracking-wide ${
    compact ? "pb-2 text-xs" : "pb-2.5 text-[13px]"
  }`;

  return (
    <div
      className={compact ? "mt-3 flex" : "mt-4.5 flex border-b"}
      style={compact ? undefined : { borderColor: "var(--color-pill)" }}
    >
      <Link
        href={`/show/${showId}`}
        className={linkClassName}
        style={{
          color: isEpisodesTab ? "var(--color-text-secondary)" : "var(--color-accent)",
          borderBottom: isEpisodesTab ? "none" : "2.5px solid var(--color-accent)",
        }}
      >
        ABOUT
      </Link>
      <Link
        href={`/show/${showId}/episodes`}
        className={linkClassName}
        style={{
          color: isEpisodesTab ? "var(--color-accent)" : "var(--color-text-secondary)",
          borderBottom: isEpisodesTab ? "2.5px solid var(--color-accent)" : "none",
        }}
      >
        EPISODES
      </Link>
    </div>
  );
}
