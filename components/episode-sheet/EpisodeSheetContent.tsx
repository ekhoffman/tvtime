import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Checkmark } from "@/components/ui/Checkmark";
import { CircleIconButton } from "@/components/ui/CircleIconButton";
import { Poster } from "@/components/ui/Poster";
import { RewatchModal } from "@/components/ui/RewatchModal";
import { ShowBadge } from "@/components/ui/ShowBadge";
import { StartWatchingModal } from "@/components/ui/StartWatchingModal";
import { UnairedEpisodeModal } from "@/components/ui/UnairedEpisodeModal";
import { DotsCarousel } from "./DotsCarousel";
import { ImdbLinkChip } from "./ImdbLinkChip";
import { useEpisodeSwipeNav } from "./useEpisodeSwipeNav";
import { episodeCode } from "@/lib/format";
import { getAdjacentEpisodeIds } from "@/lib/data/episode-utils";
import { getSeasons, getShowDetail } from "@/lib/data/shows";
import { toOriginalTvMazeImage } from "@/lib/tvmaze/image";
import { findResumePoint, resolveEpisodeWatchCount, resolveEpisodeWatched, useWatchListStore } from "@/lib/state/WatchListStore";
import { useMarkEpisodeWatched } from "@/lib/state/useMarkEpisodeWatched";
import { useStartWatchingConfirm } from "@/lib/state/useStartWatchingConfirm";
import { useUnairedConfirm } from "@/lib/state/useUnairedConfirm";
import { useUser } from "@/lib/state/UserProvider";
import type { EpisodeDetail } from "@/lib/data/types";

function formatAirdate(iso: string) {
  return new Date(iso + "T00:00:00").toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function EpisodeSheetContent({
  episode,
  backHref,
}: {
  episode: EpisodeDetail;
  /** Only set by EpisodeFullPage - renders a "back to Watch List" button
   *  inside the poster overlay itself, so it's always anchored to the photo
   *  regardless of what (like the dots carousel) sits above this component
   *  in the page. EpisodeModal has no use for it - the sheet is dismissed
   *  via its own close affordance instead. */
  backHref?: string;
}) {
  const { id: userId } = useUser();
  const store = useWatchListStore();
  const unairedConfirm = useUnairedConfirm();
  const startWatchingConfirm = useStartWatchingConfirm();
  const [rewatchOpen, setRewatchOpen] = useState(false);

  // isShowTracked's local heuristic (used just below, and by
  // useMarkEpisodeWatched's "Start Watching?" decision) can miss a tracked
  // show that's fully caught up and not recently watched (see ShowHeader's
  // identical reconciliation) - the Episode Sheet can be reached without
  // ever visiting Show Detail first (e.g. a direct link via
  // EpisodeFullPageRoute), so it needs its own reconciliation against
  // getEpisodeDetail's fresh showTracked field rather than relying on
  // ShowHeader having already run it.
  useEffect(() => {
    store.reconcileTrackedFromServer(episode.showId, episode.showTracked);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [episode.showId, episode.showTracked]);

  const watchedIndex = store.findWatchedIndex(episode.id);
  // Not every episode corresponds to a card in the Watch List right now (e.g.
  // a special, or any episode of an untracked show) - resolveEpisodeWatched
  // falls back to the store's shared local-override map for that case, same
  // mechanism Show Detail's Episodes tab resolves through, so both views
  // agree immediately with no page refetch needed.
  const watched = resolveEpisodeWatched(episode, store);
  const watchCount = resolveEpisodeWatchCount(episode, store);

  const { prevId, nextId } = getAdjacentEpisodeIds(episode);
  const activeIndex = episode.episodeIds.indexOf(episode.id);
  const { handlePointerDown, handlePointerUp, navigateTo: navigateToEpisode } = useEpisodeSwipeNav(prevId, nextId);
  const markEpisodeWatched = useMarkEpisodeWatched({
    store,
    unairedConfirm,
    startWatchingConfirm,
    showId: episode.showId,
    // Not preloaded here (unlike the Episodes tab, which already has
    // `seasons`) - only fetched if the user actually picks Start Watching.
    getResumePoint: async () => {
      const [show, seasons] = await Promise.all([getShowDetail(episode.showId, userId), getSeasons(episode.showId, userId)]);
      if (!show) return null;
      const resume = findResumePoint(seasons, store);
      return resume ? { show, episode: resume.episode, upcoming: resume.upcoming } : null;
    },
  });

  function handleCheckmarkTap() {
    if (watched) {
      setRewatchOpen(true);
      return;
    }

    markEpisodeWatched.markWatched(episode.id, episode.airdate, {
      onAfterLiveMark: (nextEpisodeId) => {
        // Auto-advance to the next queued episode, same as the card updating
        // in place on the Watch List; if there isn't one, stay put and this
        // sheet will just re-render showing the now-watched state.
        if (nextEpisodeId) navigateToEpisode(nextEpisodeId);
      },
    });
  }

  const watchedLabel = watched ? (watchCount > 1 ? `Rewatched ×${watchCount}` : "Watched") : "Not watched";

  return (
    <div
      // touch-pan-y (touch-action: pan-y): without it, the browser's default
      // touch-action leaves horizontal drags ambiguous, and on a real touch
      // device (unlike a mouse-drag test, which always fires a clean
      // pointerup) it appears to hand an in-progress horizontal drag off to
      // native gesture handling and fire pointercancel instead of pointerup
      // - meaning handlePointerUp's swipe-distance check never runs at all.
      // Restricting native handling to vertical panning only leaves
      // horizontal drags entirely to our own pointer handlers below, while
      // the synopsis body's own vertical scroll (inside this same tree)
      // still works exactly as before.
      className="flex min-h-0 flex-1 flex-col touch-pan-y"
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
    >
      <DotsCarousel count={episode.episodeIds.length} activeIndex={activeIndex} />

      <div className="relative h-[220px] shrink-0">
        <Poster
          // Cached image_url is TVMaze's "medium" size (kept small for fast
          // thumbnail loads elsewhere - see EpisodeRow) - it's too low-res to
          // stretch across this much bigger hero image, so request the
          // full-resolution version instead, falling back to the cached URL
          // itself if TVMaze doesn't have that size for this particular still.
          src={episode.imageUrl && toOriginalTvMazeImage(episode.imageUrl)}
          fallbackSrc={episode.imageUrl}
          alt={episode.name}
          label="EPISODE STILL"
          className="h-full w-full"
          priority
          showLoadingState
        />
        <div
          className="absolute inset-0"
          style={{ background: "linear-gradient(to top, rgba(0,0,0,0.75), rgba(0,0,0,0) 55%)" }}
        />
        {backHref && (
          <Link to={backHref} aria-label="Back to Watch List" className="absolute left-3 top-3 z-10">
            <CircleIconButton size={34} background="var(--color-accent)">
              <svg width="9" height="15" viewBox="0 0 9 15">
                <path d="M8 1L1 7.5L8 14" stroke="#fff" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </CircleIconButton>
          </Link>
        )}
        {/* Full page only (backHref set): anchored to the same bottom-4 line
            as the show-info block below, flanking it on the sides - that
            layout has its own back button up top (see below), so the
            corners are taken. The modal has no back button, so its arrows
            stay in the top corners like they always did - this positioning
            must not be shared between the two presentations (it was
            briefly, by accident, when this was still one unconditional
            className - the modal doesn't have the same clearance problem
            the full page needed this to solve). */}
        {prevId && (
          <button
            type="button"
            aria-label="Previous episode"
            onClick={() => navigateToEpisode(prevId)}
            className={backHref ? "absolute left-3 bottom-4" : "absolute left-3 top-4"}
          >
            <CircleIconButton size={34} background="var(--color-accent)">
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
            onClick={() => navigateToEpisode(nextId)}
            className={backHref ? "absolute right-3 bottom-4" : "absolute right-3 top-4"}
          >
            <CircleIconButton size={34} background="var(--color-accent)">
              <svg width="9" height="15" viewBox="0 0 9 15">
                <path d="M1 1L8 7.5L1 14" stroke="#fff" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </CircleIconButton>
          </button>
        )}
        {/* inset-x-16 (not the usual inset-x-5) only matters for the full
            page, whose arrows sit right where this text would otherwise
            start - the modal's arrows are up in the top corners now, out of
            this text's way, so it doesn't need the extra clearance. */}
        <div className={`absolute bottom-4 flex flex-col gap-2 ${backHref ? "inset-x-16" : "inset-x-5"}`}>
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
        <Checkmark filled={watched} size={36} onClick={handleCheckmarkTap} label={`Mark "${episode.name}" watched`} />
      </div>

      <div className="flex-1 overflow-y-auto px-5 py-4">
        {/* Fixed height matching ImdbLinkChip's h-[26px]: the chip renders
            late (after the TMDB lookup), and a row that only grew once it
            appeared shoved the summary down. */}
        <div className="flex h-[26px] items-center gap-2.5">
          <span className="text-xs font-extrabold uppercase tracking-wide" style={{ color: "var(--color-text-secondary)" }}>
            Episode Info
          </span>
          <div className="flex-1" />
          <ImdbLinkChip episode={episode} />
        </div>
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
      <UnairedEpisodeModal open={unairedConfirm.open} onConfirm={unairedConfirm.confirm} onCancel={unairedConfirm.cancel} />
      <StartWatchingModal
        open={startWatchingConfirm.open}
        onStartWatching={startWatchingConfirm.chooseStartWatching}
        onJustMark={startWatchingConfirm.chooseJustMark}
        onCancel={startWatchingConfirm.cancel}
      />
    </div>
  );
}
