"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Checkmark } from "@/components/ui/Checkmark";
import { CircleIconButton } from "@/components/ui/CircleIconButton";
import { Poster } from "@/components/ui/Poster";
import { RewatchModal } from "@/components/ui/RewatchModal";
import { ShowBadge } from "@/components/ui/ShowBadge";
import { DotsCarousel } from "./DotsCarousel";
import { episodeCode } from "@/lib/format";
import { getAdjacentEpisodeIds } from "@/lib/data/episode-utils";
import { resolveEpisodeWatchCount, resolveEpisodeWatched, useWatchListStore } from "@/lib/state/WatchListStore";
import type { EpisodeDetail } from "@/lib/data/types";

function formatAirdate(iso: string) {
  return new Date(iso + "T00:00:00").toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

// Minimum horizontal drag distance (px) before a swipe counts as a
// prev/next navigation, and it must be more horizontal than vertical so it
// doesn't hijack a vertical scroll of the synopsis body.
const SWIPE_THRESHOLD_PX = 50;

export function EpisodeSheetContent({ episode }: { episode: EpisodeDetail }) {
  const router = useRouter();
  const store = useWatchListStore();
  const [rewatchOpen, setRewatchOpen] = useState(false);
  const dragStart = useRef<{ x: number; y: number } | null>(null);

  const liveLocation = store.findLiveCard(episode.id);
  const watchedIndex = store.findWatchedIndex(episode.id);
  const queuedLocation = store.findQueuedEpisode(episode.id);
  // Not every episode corresponds to a card in the Watch List right now (e.g.
  // a special, or any episode of an untracked show) - resolveEpisodeWatched
  // falls back to the store's shared local-override map for that case, same
  // mechanism Show Detail's Episodes tab resolves through, so both views
  // agree immediately with no page refetch needed.
  const watched = resolveEpisodeWatched(episode, store);
  const watchCount = resolveEpisodeWatchCount(episode, store);

  const { prevId, nextId } = getAdjacentEpisodeIds(episode);
  const activeIndex = episode.seasonEpisodeIds.indexOf(episode.id);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "ArrowLeft" && prevId) router.replace(`/episode/${prevId}`);
      if (e.key === "ArrowRight" && nextId) router.replace(`/episode/${nextId}`);
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [prevId, nextId, router]);

  function handlePointerDown(e: React.PointerEvent) {
    dragStart.current = { x: e.clientX, y: e.clientY };
  }

  function handlePointerUp(e: React.PointerEvent) {
    const start = dragStart.current;
    dragStart.current = null;
    if (!start) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if (Math.abs(dx) < SWIPE_THRESHOLD_PX || Math.abs(dx) < Math.abs(dy)) return;
    // Swipe left (dx < 0) -> next episode; swipe right (dx > 0) -> previous.
    if (dx < 0 && nextId) router.replace(`/episode/${nextId}`);
    if (dx > 0 && prevId) router.replace(`/episode/${prevId}`);
  }

  function handleCheckmarkTap() {
    if (watched) {
      setRewatchOpen(true);
      return;
    }
    if (liveLocation) {
      const nextEpisodeId = store.markWatched(liveLocation.section, liveLocation.index);
      // Auto-advance to the next queued episode, same as the card updating in
      // place on the Watch List; if there isn't one, stay put and this sheet
      // will just re-render showing the now-watched state.
      if (nextEpisodeId) router.replace(`/episode/${nextEpisodeId}`);
    } else if (queuedLocation) {
      // Watching an episode further ahead in the queue than the card's current
      // one doesn't advance that card - it just shrinks its +N count by one,
      // since the currently-visible episode is still unwatched.
      store.markQueuedWatched(queuedLocation);
    } else {
      // Not tracked by the store at all - true for every special (they're
      // never a live/queued Watch List card) and for any other episode
      // outside the store's knowledge.
      store.markLocalWatched(episode.id, episode.showId);
    }
  }

  const watchedLabel = watched ? (watchCount > 1 ? `Rewatched ×${watchCount}` : "Watched") : "Not watched";

  return (
    <div
      className="flex min-h-0 flex-1 flex-col"
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
    >
      <DotsCarousel count={episode.seasonEpisodeIds.length} activeIndex={activeIndex} />

      <div className="relative h-[220px] shrink-0">
        <Poster src={episode.imageUrl} alt={episode.name} label="EPISODE STILL" className="h-full w-full" sizes="100vw" />
        <div
          className="absolute inset-0"
          style={{ background: "linear-gradient(to top, rgba(0,0,0,0.75), rgba(0,0,0,0) 55%)" }}
        />
        {prevId && (
          <button
            type="button"
            aria-label="Previous episode"
            onClick={() => router.replace(`/episode/${prevId}`)}
            className="absolute left-3 top-4"
          >
            <CircleIconButton size={34}>
              <svg width="9" height="15" viewBox="0 0 9 15">
                <path d="M8 1L1 7.5L8 14" stroke="#fff" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </CircleIconButton>
          </button>
        )}
        {nextId && (
          <button
            type="button"
            aria-label="Next episode"
            onClick={() => router.replace(`/episode/${nextId}`)}
            className="absolute right-3 top-4"
          >
            <CircleIconButton size={34}>
              <svg width="9" height="15" viewBox="0 0 9 15">
                <path d="M1 1L8 7.5L1 14" stroke="#fff" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </CircleIconButton>
          </button>
        )}
        <div className="absolute inset-x-5 bottom-4 flex flex-col gap-2">
          <ShowBadge
            showId={episode.showId}
            name={episode.showName}
            href={store.isShowTracked(episode.showId) ? `/show/${episode.showId}/episodes` : `/show/${episode.showId}`}
            className="w-fit whitespace-nowrap"
          />
          {!episode.isSpecial && (
            <span className="font-mono text-[13px] text-white/85">
              {episodeCode(episode.seasonNumber, episode.episodeNumber)}
            </span>
          )}
          <span className="text-2xl font-black text-white">{episode.name}</span>
        </div>
      </div>

      <div
        className="flex shrink-0 items-center gap-5 border-b px-5 py-4"
        style={{ borderColor: "var(--color-divider)" }}
      >
        <div className="flex flex-col gap-0.5">
          <span className="text-[10px] font-bold uppercase tracking-wide" style={{ color: "var(--color-text-secondary)" }}>
            Air Date
          </span>
          <span className="text-[13px] font-extrabold" style={{ color: "var(--color-text-primary)" }}>
            {formatAirdate(episode.airdate)}
          </span>
        </div>
        <div className="flex flex-col gap-0.5">
          <span className="text-[10px] font-bold uppercase tracking-wide" style={{ color: "var(--color-text-secondary)" }}>
            Status
          </span>
          <span className="text-[13px] font-extrabold" style={{ color: "var(--color-text-primary)" }}>
            {watchedLabel}
          </span>
        </div>
        <div className="flex-1" />
        <Checkmark filled={watched} size={36} onClick={handleCheckmarkTap} />
      </div>

      <div className="flex-1 overflow-y-auto px-5 py-4">
        <span className="text-xs font-extrabold uppercase tracking-wide" style={{ color: "var(--color-text-secondary)" }}>
          Episode Info
        </span>
        <p className="mt-2 text-sm leading-relaxed" style={{ color: "var(--color-text-primary)" }}>
          {episode.summary}
        </p>
      </div>

      <RewatchModal
        open={rewatchOpen}
        onClose={() => setRewatchOpen(false)}
        onRewatched={() => {
          if (watchedIndex !== null) {
            store.incrementRewatch(watchedIndex);
          } else {
            store.incrementLocalRewatch(episode.id, episode.showId, watchCount);
          }
          setRewatchOpen(false);
        }}
        onMarkUnwatched={() => {
          if (watchedIndex !== null) {
            store.markUnwatched(watchedIndex);
          } else {
            store.markLocalUnwatched(episode.id);
          }
          setRewatchOpen(false);
        }}
      />
    </div>
  );
}
