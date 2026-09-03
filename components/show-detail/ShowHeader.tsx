import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Checkmark } from "@/components/ui/Checkmark";
import { CircleIconButton } from "@/components/ui/CircleIconButton";
import { Poster } from "@/components/ui/Poster";
import { PosterPlaceholder } from "@/components/ui/PosterPlaceholder";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { RewatchModal } from "@/components/ui/RewatchModal";
import { RewatchStartConfirmModal } from "@/components/ui/RewatchStartConfirmModal";
import { ShowRewatchModal } from "@/components/ui/ShowRewatchModal";
import { OverflowMenu } from "./OverflowMenu";
import { ShowStatusBadge } from "./ShowStatusBadge";
import { ShowTabs } from "./ShowTabs";
import { findResumePoint, resolveSeason, useWatchListStore } from "@/lib/state/WatchListStore";
import type { Episode, Season, Show } from "@/lib/data/types";

// Approximate rendered height of the fixed collapsed bar below (badge row +
// back/title/checkmark row + progress + tabs, plus its own padding) - used
// by other Show Detail views (e.g. EpisodesView's initial scroll-into-view)
// to know how much space to clear at the top once the header is collapsed,
// since that bar renders `display: none` until then and can't be measured
// directly.
export const COLLAPSED_HEADER_CLEARANCE_PX = 160;

// Seasons with real per-episode data resolve against the shared store (so
// this always agrees with the Episodes tab); seasons with none (e.g. older,
// already fully-watched seasons with no live Watch List card) just trust
// their own declared counts, same as resolveSeason does per-season.
function isShowFullyWatched(seasons: Season[], store: ReturnType<typeof useWatchListStore>): boolean {
  return seasons.every((season) => {
    const resolved = resolveSeason(season, store);
    // episodeCount > 0 guard: see SeasonRow's identical guard - without it a
    // 0/0 season (no episode data yet) trivially satisfies every() for the
    // whole show, same trap as the per-season check this mirrors.
    return resolved.episodeCount > 0 && resolved.watchedCount >= resolved.episodeCount;
  });
}

// Where a fresh rewatch should start: unlike findResumePoint (first
// *unwatched* episode, used for resuming a re-tracked show), a rewatch
// deliberately restarts at absolute episode 1 regardless of any watch
// history - the whole point is a clean cycle. Specials are excluded, same as
// findResumePoint, since they never enter the Watch List.
function buildRewatchStart(seasons: Season[]): { episode: Episode; upcoming: Episode[]; allEpisodeIds: Set<number> } | null {
  const episodes = seasons
    .flatMap((season) => season.episodes)
    .filter((e) => !e.isSpecial)
    .sort((a, b) => a.seasonNumber - b.seasonNumber || (a.episodeNumber ?? 0) - (b.episodeNumber ?? 0));
  if (episodes.length === 0) return null;
  const [first, ...upcoming] = episodes;
  return { episode: first, upcoming, allEpisodeIds: new Set(episodes.map((e) => e.id)) };
}

// show.progressPercent is a server-computed snapshot, static for the whole
// page's lifetime - recomputed here against the store the same way
// isShowFullyWatched is, so the header's progress bar actually moves when an
// episode is marked/unmarked watched instead of only updating on reload.
function computeShowProgressPercent(seasons: Season[], store: ReturnType<typeof useWatchListStore>): number {
  let watched = 0;
  let total = 0;
  for (const season of seasons) {
    const resolved = resolveSeason(season, store);
    watched += resolved.watchedCount;
    total += resolved.progressTotal;
  }
  return total ? Math.round((watched / total) * 100) : 0;
}

const BackIcon = () => (
  <svg width="9" height="15" viewBox="0 0 9 15">
    <path d="M8 1L1 7.5L8 14" stroke="#fff" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const OverflowIcon = () => (
  <svg width="15" height="4" viewBox="0 0 15 4">
    <circle cx="2" cy="2" r="2" fill="#fff" />
    <circle cx="7.5" cy="2" r="2" fill="#fff" />
    <circle cx="13" cy="2" r="2" fill="#fff" />
  </svg>
);

// The one piece of markup genuinely copy-pasted between the hero and the
// collapsed bar (everything else - ShowStatusBadge, Checkmark, ProgressBar,
// ShowTabs - was already a shared component call with different props, not
// duplicated JSX). Deliberately just this and OverflowButton below, not a
// merge of the two blocks themselves - see docs/collapsed-header-notes.md for
// why that structure (fixed positioning + visibility, not a single toggled
// tree) is the hard-won fix, not an accident to clean up.
function BackButton({ size, className }: { size: number; className?: string }) {
  const location = useLocation();
  const navigate = useNavigate();
  // Hardcoding `to="/"` sent every Back tap to the Watch List regardless of
  // where the show was opened from - most visibly wrong from Search, whose
  // results (SearchResultRow) link here with no location.state of their own,
  // so there was nothing else to fall back to without this. `location.key`
  // is "default" only for the entry the app was loaded/refreshed on (no
  // in-app history to go back to, e.g. a deep link straight to /show/:id) -
  // anywhere else it's safe to actually go back, landing on whatever tab
  // (Search or Watch List) the user came from, same as EpisodeModal's
  // navigate(-1) close.
  function handleBack() {
    if (location.key === "default") {
      navigate("/");
    } else {
      navigate(-1);
    }
  }

  return (
    <button type="button" onClick={handleBack} aria-label="Back" className={className}>
      <CircleIconButton size={size} background="var(--color-accent)">
        <BackIcon />
      </CircleIconButton>
    </button>
  );
}

function OverflowButton({ size, onClick, className }: { size: number; onClick: () => void; className?: string }) {
  return (
    <button type="button" aria-label="More options" onClick={onClick} className={className}>
      <CircleIconButton size={size} background="var(--color-accent)">
        <OverflowIcon />
      </CircleIconButton>
    </button>
  );
}

export function ShowHeader({ show, seasons }: { show: Show; seasons: Season[] }) {
  const location = useLocation();
  const navigate = useNavigate();
  const store = useWatchListStore();
  const isEpisodesTab = location.pathname.endsWith("/episodes");

  // Derived from the shared store (not local state) so this reflects tracking
  // changes made from anywhere - e.g. confirming "Start watching" from the
  // Episodes tab's checkmark - not just this component's own toggle button.
  const tracked = store.isShowTracked(show.id);
  const [menuOpen, setMenuOpen] = useState(false);
  const [rewatchOpen, setRewatchOpen] = useState(false);
  const [statusModalOpen, setStatusModalOpen] = useState(false);
  const [rewatchConfirmOpen, setRewatchConfirmOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const sentinelRef = useRef<HTMLDivElement>(null);

  // isShowTracked's local heuristic only has sections membership to go on,
  // which misses a tracked show that's both fully caught up (no live card
  // anywhere - see getWatchListSections) and whose watch history isn't part
  // of the Watched section's currently-loaded page (paginated, most-recent
  // first) - a completed show from a while back reads as untracked until
  // this reconciles it against getShowDetail's own fresh, authoritative
  // tracked_shows lookup.
  useEffect(() => {
    store.reconcileTrackedFromServer(show.id, show.watchStatus === "Watching");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [show.id, show.watchStatus]);

  const watchedAll = isShowFullyWatched(seasons, store);
  const progressPercent = computeShowProgressPercent(seasons, store);

  // Show Detail should always open at the top of its own header, regardless
  // of how far the page we navigated from (e.g. the Watch List, which scrolls
  // itself to the "Watch Next" section on mount) happened to be scrolled -
  // the browser doesn't reset window scroll on this client-side navigation
  // on its own, so without this the new page can land mid-header.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  // Swap to the compact bar before the hero fully clears - not once it does.
  // The fixed back/overflow buttons above are pinned to the viewport from the
  // very first pixel of scroll, so anything scrolling underneath them (the
  // hero's own bottom-anchored badge, then the title text) would otherwise
  // pass directly through that same opaque-circle zone and visibly get eaten
  // by the buttons for the last stretch before collapse. Triggering a safety
  // margin early means that never happens - the collapse always finishes
  // before scrolling content could ever reach the buttons' vertical band.
  //
  // Uses a synchronous scroll listener (rAF-throttled) against the sentinel's
  // measured offset rather than IntersectionObserver: the observer's callback
  // isn't guaranteed to fire on every frame during fast/continuous scrolling,
  // which let `collapsed` get stuck true on a fast scroll back up to the top -
  // the bar would render inline (not actually stuck) right under the still-
  // visible full header instead of disappearing. A direct scrollY comparison
  // can't drift out of sync like that in either direction.
  useEffect(() => {
    const el = sentinelRef.current;
    if (!el) return;
    const FIXED_BUTTON_ZONE_CLEARANCE = 100;
    const threshold = Math.max(0, el.offsetTop - FIXED_BUTTON_ZONE_CLEARANCE);
    const check = () => setCollapsed(window.scrollY >= threshold);
    check();
    let ticking = false;
    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        check();
        ticking = false;
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  function handleShowCheckmark() {
    if (watchedAll) {
      setRewatchOpen(true);
      return;
    }
    // Mark every season that has real per-episode data through the store (the
    // same bulk action the Episodes tab's season checkmark uses); seasons
    // with no per-episode data have nothing further to mark.
    for (const season of seasons) {
      if (season.episodes.length === 0) continue;
      const episodeIds = new Set(season.episodes.map((e) => e.id));
      store.markSeasonWatched(season.showId, episodeIds);
    }
  }

  function handleToggleTracked() {
    if (tracked) {
      // Once fully caught up, offer a choice (mark as not watched, or start
      // a fresh rewatch) instead of untracking immediately - mid-series,
      // there's nothing to rewatch yet, so the existing immediate-untrack
      // behavior is unchanged.
      if (watchedAll) {
        setStatusModalOpen(true);
        return;
      }
      store.removeShowFromActive(show.id);
      return;
    }
    const resume = findResumePoint(seasons, store);
    if (resume) {
      store.addShowToNotStarted(show, resume.episode, resume.upcoming);
    } else {
      store.trackShowOnly(show.id);
    }
  }

  function startRewatch() {
    const start = buildRewatchStart(seasons);
    if (!start) return;
    store.startShowRewatch(show, start.episode, start.upcoming, start.allEpisodeIds);
  }

  function handleRewatchSelected() {
    // "Not marked as complete" - i.e. the show is still airing, so new
    // episodes will land mid-rewatch and queue at the end rather than
    // interrupting it. Ended shows skip straight to starting the rewatch.
    if (show.status !== "Ended") {
      setStatusModalOpen(false);
      setRewatchConfirmOpen(true);
      return;
    }
    startRewatch();
    setStatusModalOpen(false);
  }

  return (
    <>
      {/* Fixed (not absolute) so these stay pinned to the viewport as soon as the
          page scrolls, independent of the collapsed bar below - "phase 1" of the
          two-phase design, pure CSS with no JS/observer involved. At scroll
          position 0 this renders in the same visual spot the old absolute-inside-
          the-hero version did, so there's no visible change at initial load. */}
      <BackButton size={34} className="fixed left-5 top-5 z-30" />
      {/* Nothing to act on for a show that was never tracked - hidden until there's
          actually something to remove. */}
      {tracked && (
        <OverflowButton size={34} onClick={() => setMenuOpen(true)} className="fixed right-5 top-5 z-30" />
      )}

      {/* `visibility: hidden` (not `display: none`) once collapsed - this keeps the
          block's layout space reserved, so the document doesn't suddenly get
          shorter and jump-scroll when it disappears. Without this, the tail end
          of this block (whatever hasn't scrolled past the fixed collapsed bar's
          own shorter height yet) stayed visible underneath it, showing a
          duplicate-looking second ABOUT/EPISODES row until the rest of this
          block finished scrolling away on its own. */}
      {/* data-testid: this block and the fixed collapsed bar below render
          duplicate-content copies of the same badge/back-link/tabs (see this
          comment's own header for why) - CSS visibility:hidden removes an
          element from the accessibility tree, so an aria-role/name selector
          alone silently starts resolving to whichever copy is currently
          visible instead of a specific one once this toggles. Needed for
          e2e/regressions/show-header-collapse.spec.ts to reliably target
          this copy regardless of scroll/collapsed state. */}
      <div data-testid="show-header-hero" style={{ visibility: collapsed ? "hidden" : "visible" }}>
        <div className="relative h-[220px] shrink-0 overflow-hidden">
          {show.posterUrl || show.backdropUrl ? (
            <>
              {/* TVMaze only provides a portrait poster, no true landscape
                  backdrop - stretching that to fill this full-bleed band crops
                  in tight on an arbitrary slice. Blurring it as ambient fill
                  behind the actual poster (shown at its real aspect ratio)
                  reads as intentional regardless of the source image's shape. */}
              <img
                src={show.backdropUrl ?? show.posterUrl!}
                alt=""
                className="absolute inset-0 h-full w-full scale-110 object-cover blur-xl brightness-75"
              />
              <div className="absolute inset-0 flex items-center justify-center py-3.5">
                {/* Fixed width at the ~2:3 ratio TVMaze posters actually use,
                    rather than w-auto - next/image's fill mode needs the
                    parent to have real dimensions on both axes. */}
                <Poster
                  src={show.posterUrl ?? show.backdropUrl}
                  alt={show.name}
                  className="h-full w-[124px] rounded-thumb shadow-xl"
                  priority
                />
              </div>
            </>
          ) : (
            <PosterPlaceholder label="SHOW BACKDROP" className="h-full w-full" />
          )}
          <div
            className="absolute inset-0"
            style={{ background: "linear-gradient(to top, var(--color-bg), rgba(0,0,0,0) 45%)" }}
          />
          <ShowStatusBadge
            tracked={tracked}
            complete={tracked && watchedAll}
            onClick={handleToggleTracked}
            buttonClassName="absolute bottom-3.5 left-5"
            shadow
          />
          {isEpisodesTab && (
            <div className="absolute bottom-3.5 right-5">
              <Checkmark filled={watchedAll} size={34} onClick={handleShowCheckmark} label={`Mark ${show.name} watched`} />
            </div>
          )}
        </div>
        <div ref={sentinelRef} style={{ height: 1 }} />

        <div className="px-5 pt-1">
          <h1 className="text-2xl font-black" style={{ color: "var(--color-text-primary)" }}>
            {show.name}
          </h1>
          <p className="mt-1 text-[13px] font-bold" style={{ color: "var(--color-text-secondary)" }}>
            {show.seasonsCount} season{show.seasonsCount === 1 ? "" : "s"} &middot; {show.status} &middot; {show.network}
          </p>
          <div className="mt-2.5">
            <ProgressBar percent={progressPercent} thickness={6} />
          </div>

          <ShowTabs showId={show.id} isEpisodesTab={isEpisodesTab} />
        </div>
      </div>

      {/* Fixed (not sticky) collapsed bar, mirroring the phase-1 buttons above: a
          `position: sticky` element only visually pins once its own natural DOM
          position has scrolled past the top, so toggling its display before that
          point made it render inline, still lower on the page - overlapping with
          the (still-visible) full header above it instead of replacing it. Fixed
          positioning has no "natural resting spot" to be inline at, so it's either
          fully hidden or immediately pinned at the very top - no in-between state
          that can visually collide with anything. Covers the phase-1 buttons
          (z-40 vs their z-30) once engaged. */}
      <div
        data-testid="show-header-collapsed-bar"
        className="fixed left-0 right-0 top-0 z-40 px-5 pb-3.5 pt-5"
        style={{
          background: "var(--color-bg)",
          boxShadow: "0 6px 14px rgba(0,0,0,0.12)",
          display: collapsed ? "block" : "none",
        }}
      >
        <div className="flex justify-center">
          <ShowStatusBadge tracked={tracked} complete={tracked && watchedAll} onClick={handleToggleTracked} />
        </div>

        <div className="mt-2 flex items-center gap-1.5">
          <div className="flex w-[55px] shrink-0 justify-start">
            <BackButton size={26} />
          </div>
          <div className="flex-1" />
          <span className="max-w-[160px] truncate text-[15px] font-extrabold" style={{ color: "var(--color-text-primary)" }}>
            {show.name}
          </span>
          <div className="flex-1" />
          <div className="flex w-[55px] shrink-0 justify-end gap-[7px]">
            {isEpisodesTab && <Checkmark filled={watchedAll} size={26} onClick={handleShowCheckmark} label={`Mark ${show.name} watched`} />}
            {tracked && <OverflowButton size={24} onClick={() => setMenuOpen(true)} />}
          </div>
        </div>

        <div className="mt-3">
          <ProgressBar percent={progressPercent} thickness={5} />
        </div>

        <ShowTabs showId={show.id} isEpisodesTab={isEpisodesTab} compact />
      </div>

      <OverflowMenu
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        onRemove={() => {
          store.removeShowFromActive(show.id);
          setMenuOpen(false);
          navigate("/");
        }}
      />
      <RewatchModal
        open={rewatchOpen}
        onClose={() => setRewatchOpen(false)}
        onRewatched={() => setRewatchOpen(false)}
        onMarkUnwatched={() => {
          for (const season of seasons) {
            if (season.episodes.length === 0) continue;
            const episodeIds = new Set(season.episodes.map((e) => e.id));
            store.unwatchSeason(season.showId, episodeIds);
          }
          setRewatchOpen(false);
        }}
      />
      <ShowRewatchModal
        open={statusModalOpen}
        onClose={() => setStatusModalOpen(false)}
        onMarkNotWatched={() => {
          store.removeShowFromActive(show.id);
          setStatusModalOpen(false);
        }}
        onRewatch={handleRewatchSelected}
      />
      <RewatchStartConfirmModal
        open={rewatchConfirmOpen}
        onCancel={() => setRewatchConfirmOpen(false)}
        onConfirm={() => {
          startRewatch();
          setRewatchConfirmOpen(false);
        }}
      />
    </>
  );
}
