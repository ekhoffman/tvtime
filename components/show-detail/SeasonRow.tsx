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
  // Completion (checkmark fill/tap) still checks against every episode TVMaze
  // has logged, aired or not - an actively-airing season isn't "done" just
  // because you're caught up on what's aired so far. episodeCount > 0 guard:
  // without it, a season with no episode data yet (0/0) trivially satisfies
  // >=, rendering as already complete - getSeasons filters these out
  // already, but this stays defensive rather than relying solely on that.
  const full = season.episodeCount > 0 && season.watchedCount >= season.episodeCount;
  // The bar/ratio display, though, only counts unaired episodes once
  // they're actually watched - see Season.progressTotal. Guarded against
  // 0/0 (a season announced but nothing in it has aired yet).
  const percent = season.progressTotal ? (season.watchedCount / season.progressTotal) * 100 : 0;
  const seasonLabel = season.isSpecials ? "Specials" : `Season ${season.number}`;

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
          {seasonLabel}
        </span>
        <span className="font-mono text-xs font-semibold" style={{ color: "var(--color-text-secondary)" }}>
          {season.watchedCount}/{season.progressTotal}
        </span>
        <Checkmark filled={full} size={26} onClick={onSeasonCheckmark} label={`Mark ${seasonLabel} watched`} />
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
