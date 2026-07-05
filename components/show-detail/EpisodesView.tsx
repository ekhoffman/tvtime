"use client";

import { useEffect, useRef, useState } from "react";
import { RewatchModal } from "@/components/ui/RewatchModal";
import { COLLAPSED_HEADER_CLEARANCE_PX } from "./ShowHeader";
import { SeasonRow } from "./SeasonRow";
import { resolveSeason, useWatchListStore } from "@/lib/state/WatchListStore";
import type { Season } from "@/lib/data/types";

type RewatchTarget = {
  seasonIndex: number;
  episodeId?: number;
  /** Set when this episode/season is tracked by the shared Watch List store,
   *  so rewatch/unwatch should route through it instead of local-only state. */
  storeWatchedIndex?: number;
};

export function EpisodesView({ initialSeasons }: { initialSeasons: Season[] }) {
  const store = useWatchListStore();
  const [seasons, setSeasons] = useState(initialSeasons);
  const [rewatchTarget, setRewatchTarget] = useState<RewatchTarget | null>(null);
  // Captured once at mount, from the server's initial default-expand choice
  // (the first season with something unwatched) - deliberately not
  // recomputed as watch state changes later, so it doesn't fight the user's
  // own manual expand/collapse toggles after load.
  const autoExpandedSeasonId = useRef(initialSeasons.find((s) => s.expanded)?.id ?? null).current;
  const autoExpandedRowRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (autoExpandedSeasonId === null) return;
    const el = autoExpandedRowRef.current;
    if (!el) return;
    // Deferred a frame so this runs after ShowHeader's own mount effect
    // (which resets scroll to 0) has committed, rather than racing it.
    const frame = requestAnimationFrame(() => {
      const rect = el.getBoundingClientRect();
      const hiddenBelowFold = rect.top > window.innerHeight;
      if (!hiddenBelowFold) return;
      const target = window.scrollY + rect.top - COLLAPSED_HEADER_CLEARANCE_PX;
      window.scrollTo({ top: Math.max(0, target) });
    });
    return () => cancelAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const resolvedSeasons = seasons.map((s) => resolveSeason(s, store));

  function toggleExpand(seasonIndex: number) {
    setSeasons((prev) =>
      prev.map((s, i) => (i === seasonIndex ? { ...s, expanded: !s.expanded } : s))
    );
  }

  function handleSeasonCheckmark(seasonIndex: number) {
    const resolved = resolvedSeasons[seasonIndex];
    if (resolved.watchedCount >= resolved.episodeCount) {
      setRewatchTarget({ seasonIndex });
      return;
    }

    // Route through the store for any episodes it tracks (e.g. the show's
    // current Watch List card or its queue) so bulk-marking doesn't get
    // silently reverted by the store-vs-local reconciliation above; anything
    // the store doesn't know about is handled by the local update below.
    if (resolved.episodes.length > 0) {
      const episodeIds = new Set(resolved.episodes.map((e) => e.id));
      store.markSeasonWatched(resolved.showId, episodeIds);
    }

    setSeasons((prev) =>
      prev.map((s, i) =>
        i === seasonIndex
          ? { ...s, watchedCount: s.episodeCount, episodes: s.episodes.map((e) => ({ ...e, watched: true })) }
          : s
      )
    );
  }

  function handleEpisodeCheckmark(seasonIndex: number, episodeId: number) {
    const resolved = resolvedSeasons[seasonIndex];
    const episode = resolved.episodes.find((e) => e.id === episodeId);
    if (!episode) return;

    if (episode.watched) {
      const watchedIndex = store.findWatchedIndex(episodeId);
      setRewatchTarget({ seasonIndex, episodeId, storeWatchedIndex: watchedIndex ?? undefined });
      return;
    }

    const liveLocation = store.findLiveCard(episodeId);
    const queuedLocation = store.findQueuedEpisode(episodeId);
    if (liveLocation) {
      store.markWatched(liveLocation.section, liveLocation.index);
      return;
    }
    if (queuedLocation) {
      store.markQueuedWatched(queuedLocation);
      return;
    }

    // Not tracked by the store at all - true for every special (they're
    // never a live/queued Watch List card) and for any other episode outside
    // the store's knowledge. Routes through the store's shared local-override
    // map (rather than local-only state) so other views resolving through
    // resolveEpisodeWatched - e.g. the Episode Sheet - see this immediately.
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
    store.markLocalWatched(episodeId, resolved.showId);
  }

  function closeRewatch() {
    setRewatchTarget(null);
  }

  function handleRewatched() {
    if (!rewatchTarget) return;
    if (rewatchTarget.storeWatchedIndex !== undefined) {
      store.incrementRewatch(rewatchTarget.storeWatchedIndex);
      closeRewatch();
      return;
    }

    // Local-only (e.g. a special, never a store-tracked live/queued card) -
    // same shared-store approach as handleEpisodeCheckmark above.
    const { seasonIndex, episodeId } = rewatchTarget;
    if (episodeId !== undefined) {
      const resolved = resolvedSeasons[seasonIndex];
      const episode = resolved.episodes.find((e) => e.id === episodeId);
      setSeasons((prev) =>
        prev.map((s, i) =>
          i === seasonIndex
            ? { ...s, episodes: s.episodes.map((e) => (e.id === episodeId ? { ...e, watchCount: e.watchCount + 1 } : e)) }
            : s
        )
      );
      store.incrementLocalRewatch(episodeId, resolved.showId, episode?.watchCount ?? 1);
    }
    closeRewatch();
  }

  function handleMarkUnwatched() {
    if (!rewatchTarget) return;
    if (rewatchTarget.storeWatchedIndex !== undefined) {
      store.markUnwatched(rewatchTarget.storeWatchedIndex);
      closeRewatch();
      return;
    }

    const { seasonIndex, episodeId } = rewatchTarget;
    if (episodeId === undefined) {
      const resolved = resolvedSeasons[seasonIndex];
      if (resolved.episodes.length > 0) {
        const episodeIds = new Set(resolved.episodes.map((e) => e.id));
        store.unwatchSeason(resolved.showId, episodeIds);
      }
    } else {
      store.markLocalUnwatched(episodeId);
    }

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
      <div>
        {resolvedSeasons.map((season, i) => (
          <div
            key={season.id}
            ref={(el) => {
              if (season.id === autoExpandedSeasonId) autoExpandedRowRef.current = el;
            }}
          >
            <SeasonRow
              season={season}
              onToggleExpand={() => toggleExpand(i)}
              onSeasonCheckmark={() => handleSeasonCheckmark(i)}
              onEpisodeCheckmark={(episodeId) => handleEpisodeCheckmark(i, episodeId)}
            />
          </div>
        ))}
      </div>

      <RewatchModal
        open={rewatchTarget !== null}
        onClose={closeRewatch}
        onRewatched={handleRewatched}
        onMarkUnwatched={handleMarkUnwatched}
      />
    </div>
  );
}
