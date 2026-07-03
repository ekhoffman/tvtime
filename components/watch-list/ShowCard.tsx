"use client";

import Link from "next/link";
import { Badge } from "@/components/ui/Badge";
import { Checkmark } from "@/components/ui/Checkmark";
import { PosterPlaceholder } from "@/components/ui/PosterPlaceholder";
import { episodeCode } from "@/lib/mock/format";
import type { WatchListCard } from "@/lib/data/types";

export function ShowCard({
  card,
  onToggleWatched,
}: {
  card: WatchListCard;
  onToggleWatched: () => void;
}) {
  const { show, episode, watched, watchCount, upcomingEpisodes, badge } = card;

  return (
    <div
      className="animate-card-in mb-2 flex items-center gap-3 rounded-card p-2.5"
      style={{ background: "var(--color-card)", opacity: watched ? "var(--watched-opacity)" : 1 }}
    >
      <Link href={`/episode/${episode.id}`} className="flex flex-1 items-center gap-3 min-w-0">
        <PosterPlaceholder label="POSTER" className="h-20 w-14 rounded-thumb" />
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge variant="chip">{show.name}</Badge>
            {badge && <Badge variant="accent">{badge}</Badge>}
          </div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs" style={{ color: "var(--color-text-secondary)" }}>
              {episodeCode(episode.seasonNumber, episode.episodeNumber)}
            </span>
            {upcomingEpisodes.length > 0 && <Badge variant="accent-soft">+{upcomingEpisodes.length}</Badge>}
          </div>
          <span className="truncate text-[15px] font-extrabold" style={{ color: "var(--color-text-primary)" }}>
            {episode.name}
          </span>
        </div>
      </Link>
      <div className="relative shrink-0">
        <Checkmark filled={watched} size={30} onClick={onToggleWatched} />
        {watched && watchCount > 1 && (
          <span
            className="absolute -right-2.5 -top-2 rounded-full px-1.5 py-0.5 text-[9px] font-extrabold"
            style={{
              background: "var(--color-bg)",
              color: "var(--color-accent)",
              border: "1.5px solid var(--color-accent)",
            }}
          >
            &times;{watchCount}
          </span>
        )}
      </div>
    </div>
  );
}
