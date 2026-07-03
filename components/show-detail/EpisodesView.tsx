"use client";

import { useState } from "react";
import { RewatchModal } from "@/components/ui/RewatchModal";
import { SectionLabel } from "@/components/ui/SectionLabel";
import { SeasonRow } from "./SeasonRow";
import type { Season } from "@/lib/data/types";

type RewatchTarget = { seasonIndex: number; episodeId?: number };

export function EpisodesView({ initialSeasons }: { initialSeasons: Season[] }) {
  const [seasons, setSeasons] = useState(initialSeasons);
  const [rewatchTarget, setRewatchTarget] = useState<RewatchTarget | null>(null);

  function toggleExpand(seasonIndex: number) {
    setSeasons((prev) =>
      prev.map((s, i) => (i === seasonIndex ? { ...s, expanded: !s.expanded } : s))
    );
  }

  function handleSeasonCheckmark(seasonIndex: number) {
    const season = seasons[seasonIndex];
    if (season.watchedCount < season.episodeCount) {
      setSeasons((prev) =>
        prev.map((s, i) =>
          i === seasonIndex
            ? { ...s, watchedCount: s.episodeCount, episodes: s.episodes.map((e) => ({ ...e, watched: true })) }
            : s
        )
      );
    } else {
      setRewatchTarget({ seasonIndex });
    }
  }

  function handleEpisodeCheckmark(seasonIndex: number, episodeId: number) {
    const season = seasons[seasonIndex];
    const episode = season.episodes.find((e) => e.id === episodeId);
    if (!episode) return;
    if (!episode.watched) {
      setSeasons((prev) =>
        prev.map((s, i) =>
          i === seasonIndex
            ? {
                ...s,
                watchedCount: s.watchedCount + 1,
                episodes: s.episodes.map((e) => (e.id === episodeId ? { ...e, watched: true } : e)),
              }
            : s
        )
      );
    } else {
      setRewatchTarget({ seasonIndex, episodeId });
    }
  }

  function closeRewatch() {
    setRewatchTarget(null);
  }

  function handleMarkUnwatched() {
    if (!rewatchTarget) return;
    const { seasonIndex, episodeId } = rewatchTarget;
    setSeasons((prev) =>
      prev.map((s, i) => {
        if (i !== seasonIndex) return s;
        if (episodeId === undefined) {
          return { ...s, watchedCount: 0, episodes: s.episodes.map((e) => ({ ...e, watched: false })) };
        }
        return {
          ...s,
          watchedCount: Math.max(0, s.watchedCount - 1),
          episodes: s.episodes.map((e) => (e.id === episodeId ? { ...e, watched: false } : e)),
        };
      })
    );
    closeRewatch();
  }

  return (
    <div className="px-5 pb-10">
      <SectionLabel>All Episodes</SectionLabel>
      <div>
        {seasons.map((season, i) => (
          <SeasonRow
            key={season.id}
            season={season}
            onToggleExpand={() => toggleExpand(i)}
            onSeasonCheckmark={() => handleSeasonCheckmark(i)}
            onEpisodeCheckmark={(episodeId) => handleEpisodeCheckmark(i, episodeId)}
          />
        ))}
      </div>

      <RewatchModal
        open={rewatchTarget !== null}
        onClose={closeRewatch}
        onRewatched={closeRewatch}
        onMarkUnwatched={handleMarkUnwatched}
      />
    </div>
  );
}
