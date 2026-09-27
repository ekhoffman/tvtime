"use client";

import { hasAired } from "@/lib/data/episode-utils";
import type { Episode, ShowSummary } from "@/lib/data/types";
import type { WatchListStoreValue } from "@/lib/state/WatchListStore";
import type { useStartWatchingConfirm } from "@/lib/state/useStartWatchingConfirm";
import type { useUnairedConfirm } from "@/lib/state/useUnairedConfirm";

type ResumePoint = { show: ShowSummary; episode: Episode; upcoming: Episode[] };

// Shared "mark this episode watched" orchestration used by both Show Detail's
// Episodes tab and the Episode Sheet - resolve where the episode lives (a
// live Watch List card, queued behind one, or neither) → run the unaired-
// episode confirm around the actual mutation → run the untracked-show
// "Start watching" confirm around *that*. The two call sites previously
// duplicated this near-line-for-line; only what genuinely differs between
// them is parameterized here.
export function useMarkEpisodeWatched({
  store,
  unairedConfirm,
  startWatchingConfirm,
  showId,
  getResumePoint,
}: {
  store: WatchListStoreValue;
  unairedConfirm: ReturnType<typeof useUnairedConfirm>;
  startWatchingConfirm: ReturnType<typeof useStartWatchingConfirm>;
  showId: number;
  /** Resolves what "Start watching" should track for this show - sync when
   *  seasons are already loaded (the Episodes tab has them), async when they
   *  need fetching on demand (the Episode Sheet only has the one episode).
   *  Null means there's nothing to resume (already fully watched, or the
   *  show couldn't be loaded) - trackShowOnly is used instead. */
  getResumePoint: () => ResumePoint | null | Promise<ResumePoint | null>;
}) {
  function markWatched(
    episodeId: number,
    airing: { airdate: string; airstamp?: string },
    callbacks?: {
      /** Episode wasn't tracked by the store at all (a special, or any
       *  episode of an untracked show) - local view state needs its own echo
       *  since `markLocalWatched` alone doesn't trigger a re-render, e.g.
       *  the Episodes tab's own `seasons` state. */
      onLocalMark?: () => void;
      /** A live card was advanced - carries the id of whatever episode
       *  became current next, if any (e.g. so the Episode Sheet can
       *  auto-navigate there). */
      onAfterLiveMark?: (nextEpisodeId: number | null) => void;
    }
  ) {
    function commitWatched() {
      unairedConfirm.guard(hasAired(airing), () => {
        const liveLocation = store.findLiveCard(episodeId);
        const queuedLocation = store.findQueuedEpisode(episodeId);
        if (liveLocation) {
          const nextEpisodeId = store.markWatched(liveLocation.section, liveLocation.index);
          callbacks?.onAfterLiveMark?.(nextEpisodeId);
          return;
        }
        if (queuedLocation) {
          // Watching an episode further ahead in the queue than the card's
          // current one doesn't advance that card - it just shrinks its +N
          // count by one, since the currently-visible episode is still unwatched.
          store.markQueuedWatched(queuedLocation);
          return;
        }

        // Not tracked by the store at all. Routes through the store's shared
        // local-override map (rather than only local component state) so
        // other views resolving through resolveEpisodeWatched agree immediately.
        callbacks?.onLocalMark?.();
        store.markLocalWatched(episodeId, showId);
      });
    }

    // A show with no live/queued card for this episode isn't necessarily
    // untracked (could be a special, or a fully-watched show with no current
    // card) - isShowTracked is the real "not watching at all" signal this
    // modal should key off, not just the live/queued lookups above.
    startWatchingConfirm.guard(store.isShowTracked(showId), commitWatched, async () => {
      const resume = await getResumePoint();
      // Can't just call addShowToNotStarted followed by commitWatched here:
      // commitWatched's findLiveCard/findQueuedEpisode would read this
      // component's stale `sections` closure (setSections hasn't applied
      // yet), always miss the card just added, and wrongly fall through to
      // the local-override branch - leaving the new card stuck in Not
      // Started and nothing appended to Watched history. Track + mark as one
      // atomic sections transform instead.
      unairedConfirm.guard(hasAired(airing), () => {
        if (resume) {
          const nextEpisodeId = store.addShowToNotStartedAndMarkWatched(
            resume.show,
            resume.episode,
            resume.upcoming,
            episodeId
          );
          callbacks?.onAfterLiveMark?.(nextEpisodeId);
        } else {
          callbacks?.onLocalMark?.();
          store.trackShowOnly(showId);
          store.markLocalWatched(episodeId, showId);
        }
      });
    });
  }

  return { markWatched };
}
