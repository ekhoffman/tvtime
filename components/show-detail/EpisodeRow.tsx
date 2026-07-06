"use client";

import Link from "next/link";
import { Checkmark } from "@/components/ui/Checkmark";
import { Poster } from "@/components/ui/Poster";
import { episodeCode } from "@/lib/format";
import type { EpisodeWithWatchState } from "@/lib/data/types";

export function EpisodeRow({
  episode,
  watched,
  onToggleWatched,
}: {
  episode: EpisodeWithWatchState;
  watched: boolean;
  onToggleWatched: () => void;
}) {
  return (
    <div className="flex items-center gap-3">
      <Link href={`/episode/${episode.id}`} className="flex min-w-0 flex-1 items-center gap-3">
        <Poster src={episode.imageUrl} alt={episode.name} className="h-10 w-16 rounded-thumb" sizes="64px" />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          {!episode.isSpecial && (
            <span className="font-mono text-[11px] font-semibold" style={{ color: "var(--color-text-secondary)" }}>
              {episodeCode(episode.seasonNumber, episode.episodeNumber)}
            </span>
          )}
          <span className="min-w-0 truncate text-sm font-extrabold" style={{ color: "var(--color-text-primary)" }}>
            {episode.name}
          </span>
        </div>
      </Link>
      <Checkmark filled={watched} size={26} onClick={onToggleWatched} label={`Mark "${episode.name}" watched`} />
    </div>
  );
}
