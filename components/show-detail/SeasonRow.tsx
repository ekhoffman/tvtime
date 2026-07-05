import { Checkmark } from "@/components/ui/Checkmark";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { EpisodeRow } from "./EpisodeRow";
import type { Season } from "@/lib/data/types";

export function SeasonRow({
  season,
  onToggleExpand,
  onSeasonCheckmark,
  onEpisodeCheckmark,
}: {
  season: Season;
  onToggleExpand: () => void;
  onSeasonCheckmark: () => void;
  onEpisodeCheckmark: (episodeId: number) => void;
}) {
  const full = season.watchedCount >= season.episodeCount;
  const percent = (season.watchedCount / season.episodeCount) * 100;

  return (
    <div className="border-b py-3.5" style={{ borderColor: "var(--color-divider)" }}>
      <div className="flex items-center gap-2.5">
        <button type="button" aria-label={season.expanded ? "Collapse" : "Expand"} onClick={onToggleExpand}>
          <svg
            width="9"
            height="15"
            viewBox="0 0 9 15"
            style={{ transform: season.expanded ? "rotate(90deg)" : undefined }}
          >
            <path
              d="M1 1l6 6.5-6 6.5"
              stroke="var(--color-text-secondary)"
              strokeWidth="2"
              fill="none"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
        <span className="flex-1 text-[15px] font-extrabold" style={{ color: "var(--color-text-primary)" }}>
          {season.isSpecials ? "Specials" : `Season ${season.number}`}
        </span>
        <span className="font-mono text-xs font-semibold" style={{ color: "var(--color-text-secondary)" }}>
          {season.watchedCount}/{season.episodeCount}
        </span>
        <Checkmark filled={full} size={26} onClick={onSeasonCheckmark} />
      </div>
      <div className="mt-2.5">
        <ProgressBar percent={percent} thickness={4} />
      </div>

      {season.expanded && season.episodes.length > 0 && (
        <div className="mt-3.5 flex flex-col gap-2.5">
          {season.episodes.map((episode) => (
            <EpisodeRow
              key={episode.id}
              episode={episode}
              watched={episode.watched}
              onToggleWatched={() => onEpisodeCheckmark(episode.id)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
