"use client";

import { useRouter } from "next/navigation";
import { Badge } from "@/components/ui/Badge";
import { Checkmark } from "@/components/ui/Checkmark";
import { Poster } from "@/components/ui/Poster";
import { ShowBadge } from "@/components/ui/ShowBadge";
import { episodeCode } from "@/lib/format";
import type { WatchListCard } from "@/lib/data/types";

export function ShowCard({
  card,
  onToggleWatched,
}: {
  card: WatchListCard;
  onToggleWatched: () => void;
}) {
  const router = useRouter();
  const { show, episode, watched, watchCount, upcomingEpisodes, badge } = card;

  return (
    <div
      className="animate-card-in mb-2 flex items-center gap-3 rounded-card p-2.5"
      style={{ background: "var(--color-card)", opacity: watched ? "var(--watched-opacity)" : 1 }}
    >
      {/* Not an <a> - the show badge below is a real link and can't nest inside one. */}
      <div
        role="link"
        tabIndex={0}
        onClick={() => router.push(`/episode/${episode.id}`)}
        onKeyDown={(e) => {
          if (e.key === "Enter") router.push(`/episode/${episode.id}`);
        }}
        className="flex flex-1 cursor-pointer items-center gap-3 min-w-0"
      >
        <Poster src={show.posterUrl} alt={show.name} label="POSTER" className="h-20 w-14 rounded-thumb" sizes="56px" />
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <ShowBadge showId={show.id} name={show.name} />
            {badge && <Badge variant="accent">{badge}</Badge>}
          </div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs" style={{ color: "var(--color-text-secondary)" }}>
              {episodeCode(episode.seasonNumber, episode.episodeNumber)}
            </span>
            {upcomingEpisodes.length > 0 && <Badge variant="accent-soft">+{upcomingEpisodes.length}</Badge>}
          </div>
          <span className="min-w-0 truncate text-[15px] font-extrabold" style={{ color: "var(--color-text-primary)" }}>
            {episode.name}
          </span>
        </div>
      </div>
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
