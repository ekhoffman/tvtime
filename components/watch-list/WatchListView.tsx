"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { SectionLabel, SectionLabelSkeleton } from "@/components/ui/SectionLabel";
import { ShowCard } from "./ShowCard";
import { WatchListCardSkeleton } from "./WatchListCardSkeleton";
import { RewatchModal } from "@/components/ui/RewatchModal";
import { UnairedEpisodeModal } from "@/components/ui/UnairedEpisodeModal";
import { hasAired } from "@/lib/data/episode-utils";
import { useWatchListStore, type SectionKey } from "@/lib/state/WatchListStore";
import { useUnairedConfirm } from "@/lib/state/useUnairedConfirm";

// Enough to fill a typical phone viewport without over-rendering.
const SKELETON_COUNT = 6;

// Watch Next/Watch Later/Not Started are already fully computed server-side
// (cheap - bounded by tracked-show count, unlike Watched which is bounded by
// total episode history and genuinely needs server-side pagination).
// Rendering hundreds of ShowCards at once was the real cause of a 40s+ page
// load once real data revealed how large these sections get, so this caps
// how much of the already-fetched list gets turned into DOM initially,
// revealing more client-side (no extra request) as the user asks for it.
const SECTION_PAGE_SIZE = 20;
// Watch Next specifically pages at a tighter threshold - it's the section the
// user actually scans every visit, so it stays short even before the
// Watch Later/Not Started page size above kicks in.
const WATCH_NEXT_PAGE_SIZE = 10;
// Roughly how many Watch Next cards fit above the fold on a typical phone
// viewport - the page lands scrolled to this section by default (see the
// mount effect below), so these are the actual LCP candidates, not whatever
// happens to render first in DOM order.
const PRIORITY_CARD_COUNT = 4;
// Unlike the three sections above, Watched grows by one entry on every
// single mark-watched action for the lifetime of the session (never
// replaced in place, always appended - see advanceEpisode) - rendering it
// unbounded means it never stops pushing Watch Next further down, which is
// the actual root cause of a scroll-jump-on-mark-watched bug that survived
// several other fixes this session (a hand-rolled scroll compensation, then
// native overflow-anchor, then a key-remount bug fix - none of which
// addressed this growth itself). Capping the rendered slice to the most
// recent N (nearest Watch Next, since this section is oldest-first) means
// marking something watched only ever nets a ~0 height change once already
// at the cap (one card leaves the visible window as one enters), instead of
// permanent growth - coincidentally the same value as lib/data/watch-list.ts's
// own WATCHED_PAGE_SIZE (the server fetch page size), but this constant is
// independent and controls only what's rendered client-side.
const WATCHED_VISIBLE_PAGE_SIZE = 10;

// Shared "reveal more of this section" control - same primary (accent-filled)
// styling everywhere, except in the Watched section, where `dimmed` applies
// the same reduced-opacity treatment as its already-watched cards (see
// ShowCard's `--watched-opacity`) so the button reads as part of that
// disabled-looking history rather than a normal call to action.
function ShowMoreButton({
  onClick,
  disabled,
  loading,
  dimmed,
}: {
  onClick: () => void;
  disabled?: boolean;
  loading?: boolean;
  dimmed?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      // `<button>` defaults to inline-block, which breaks normal margin
      // collapsing against the block-level cards/labels around it (an
      // inconsistent ~2px gap instead of the usual 8px mb-2 rhythm) - `block`
      // makes it collapse the same as everything else in the list.
      className="mb-2 block w-full rounded-full py-2.5 text-center text-sm font-extrabold text-white"
      style={{ background: "var(--color-accent)", opacity: dimmed ? "var(--watched-opacity)" : undefined }}
    >
      {loading ? "Loading…" : "Show more"}
    </button>
  );
}

export function WatchListView() {
  const store = useWatchListStore();
  const { sections, historyLoaded, liveTrioLoaded } = store;
  const unairedConfirm = useUnairedConfirm();
  const [rewatchTarget, setRewatchTarget] = useState<number | null>(null);
  // False on both the server-rendered first paint and the client's initial
  // hydration pass - real content (and its since-corrected scroll position)
  // only appears once the mount effect below has actually set that position,
  // so this first frame never shows the top of Watched before jumping down.
  const [ready, setReady] = useState(false);
  const [visibleWatched, setVisibleWatched] = useState(WATCHED_VISIBLE_PAGE_SIZE);
  const [visibleWatchNext, setVisibleWatchNext] = useState(WATCH_NEXT_PAGE_SIZE);
  const [visibleWatchLater, setVisibleWatchLater] = useState(SECTION_PAGE_SIZE);
  const [visibleNotStarted, setVisibleNotStarted] = useState(SECTION_PAGE_SIZE);
  const watchNextRef = useRef<HTMLDivElement>(null);
  const watchLaterRef = useRef<HTMLDivElement>(null);
  const notStartedRef = useRef<HTMLDivElement>(null);

  // Tracks whether the scroll-to-target effect below is running for the
  // initial mount or because TabsChrome's "Watch List" title was tapped
  // (store.returnHomeSignal bumped) - the former should land instantly (no
  // visible animation on load), the latter reads better as a deliberate,
  // animated jump back to the top of the feed.
  const isInitialMount = useRef(true);

  useLayoutEffect(() => {
    let cancelled = false;

    function scrollToTarget(behavior: ScrollBehavior) {
      if (cancelled) return;
      // Land on Watch Next by default; if there's nothing there, the next-best
      // "what should I do now" section, in the same top-to-bottom order they render.
      const target =
        sections.watchNext.length > 0
          ? watchNextRef.current
          : sections.watchLater.length > 0
            ? watchLaterRef.current
            : sections.notStarted.length > 0
              ? notStartedRef.current
              : null;
      // TabsLayout's own scroll container, not window/document - see its
      // comment for why: scrolling a nested overflow container never
      // triggers or depends on iOS Chrome's address-bar chrome animation,
      // sidestepping the whole class of bug window.scrollTo kept running
      // into (confirmed via real-device debug data that the old window
      // scrollY math was already landing correctly - the chrome's own
      // animation lag was the actual problem, not our target math).
      const container = document.getElementById("tab-scroll-container");
      if (target && container) {
        // The target's own top has zero margin (SectionLabel only ever has
        // bottom spacing - see its comment), so without this the label lands
        // flush against the tab controls with no gap, unlike every other gap in
        // the list. GAP_PX matches ShowCard/SectionLabel's mb-2/pb-2 rhythm.
        const GAP_PX = 8;
        const containerTop = container.getBoundingClientRect().top;
        const rectTop = target.getBoundingClientRect().top;
        const scrollTarget = container.scrollTop + (rectTop - containerTop) - GAP_PX;
        container.scrollTo({ top: scrollTarget, behavior });
      }
    }

    function initialScroll() {
      if (cancelled) return;
      // Watch Next/Watch Later/Not Started (this logic's only possible
      // targets) arrive together as the "live trio" - see WatchListStore's
      // liveTrioLoaded. Bailing out here while it's still false means this
      // never scrolls to/measures against a target that's empty only
      // because its data hasn't arrived yet, and (per the dependency array
      // below) it re-runs the instant liveTrioLoaded actually flips true.
      if (!liveTrioLoaded) return;
      const wasInitialMount = isInitialMount.current;
      scrollToTarget(wasInitialMount ? "auto" : "smooth");
      isInitialMount.current = false;
      setReady(true);
    }

    initialScroll();

    // Runs on mount, again once liveTrioLoaded actually flips true (see
    // initialScroll's guard above), and again every time store.returnHomeSignal
    // is bumped (TabsChrome's "Watch List" title tap) - deliberately not
    // depending on `sections` itself, so marking something watched elsewhere
    // doesn't also yank the scroll position back to Watch Next.
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store.returnHomeSignal, liveTrioLoaded]);

  function handleToggle(section: SectionKey, index: number) {
    const card = sections[section][index];
    if (!card.watched) {
      // A Watch List card's episode is always already-aired in practice (see
      // getWatchListSections), but this still routes through the shared
      // guard for consistency with Show Detail/the Episode Sheet.
      unairedConfirm.guard(hasAired(card.episode.airdate), () => {
        store.markWatched(section, index);
      });
    } else {
      const watchedIndex = store.findWatchedIndex(card.episode.id);
      if (watchedIndex !== null) setRewatchTarget(watchedIndex);
    }
  }

  function handleRewatched() {
    if (rewatchTarget === null) return;
    store.incrementRewatch(rewatchTarget);
    setRewatchTarget(null);
  }

  function handleMarkUnwatched() {
    if (rewatchTarget === null) return;
    store.markUnwatched(rewatchTarget);
    setRewatchTarget(null);
  }

  // Real index into sections.watched of the first entry the visibleWatched
  // slice below actually shows - handleToggle reads sections[section][index]
  // directly against the full array, so any slice-local index handed to it
  // for "watched" must be offset back by this amount first.
  const watchedStartIndex = Math.max(0, sections.watched.length - visibleWatched);

  // Gated on both loaded flags - otherwise "genuinely empty" and "hasn't
  // arrived yet" are indistinguishable and this would flash before either
  // fetch (see AppProviders) has had a chance to resolve.
  const isEmpty =
    historyLoaded &&
    liveTrioLoaded &&
    sections.watched.length === 0 &&
    sections.watchNext.length === 0 &&
    sections.watchLater.length === 0 &&
    sections.notStarted.length === 0;

  if (isEmpty) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-2 px-8 text-center">
        <p className="text-[15px] font-bold" style={{ color: "var(--color-text-primary)" }}>
          Nothing tracked yet
        </p>
        <p className="text-sm" style={{ color: "var(--color-text-secondary)" }}>
          Head to the Search tab to find a show and start tracking.
        </p>
      </div>
    );
  }

  return (
    <div className="px-5 pb-10 pt-3.5">
      {/* History and the live trio (Watch Next/Watch Later/Not Started)
          share one wrapper here so the skeleton overlay below (absolutely
          positioned at inset:0 of THIS div) always lands at the very top,
          regardless of how tall History's real content ends up being.
          History mounts as soon as historyLoaded is true - same as the live
          trio mounting on liveTrioLoaded - but both stay invisible (not
          skeleton'd) until `ready`, via the shared visibility toggle below.
          Mounting History early (rather than gating it on `ready` too) is
          what keeps it OUT of the DOM-height calculation the mount effect's
          scrollToTarget relies on from going stale: that effect measures
          watchNextRef's position while still inside the same layout effect
          that flips `ready`, so if History's real height weren't already
          present in the DOM at that moment, the scroll target would be
          computed against a shorter page than the one the user actually
          sees once History's content pops in - landing the "jump" on
          History instead of Watch Next. */}
      <div className="relative">
        {!ready && (
          <div className="absolute inset-0">
            <SectionLabelSkeleton />
            {Array.from({ length: SKELETON_COUNT }, (_, i) => (
              <WatchListCardSkeleton key={`live-${i}`} />
            ))}
          </div>
        )}
        <div style={{ visibility: ready ? "visible" : "hidden" }}>
          {historyLoaded && (
            <>
              {(sections.hasMoreWatched || sections.watched.length > visibleWatched) && (
                // Older watched episodes live above (scroll up from) what's currently
                // loaded, since this section is oldest-first with the most recent at
                // the bottom - so "load more" belongs at the top, not the bottom.
                // Shown either when there's more history on the server
                // (hasMoreWatched) or when there's already-loaded history just
                // hidden by the visibleWatched cap below - clicking always reveals
                // more of what's already loaded first, only hitting the network if
                // genuinely needed (loadMoreWatched has no hasMoreWatched guard of
                // its own, so calling it unconditionally here would waste a
                // request once the server truly has nothing more to give).
                <ShowMoreButton
                  onClick={() => {
                    setVisibleWatched((n) => n + WATCHED_VISIBLE_PAGE_SIZE);
                    if (sections.hasMoreWatched) store.loadMoreWatched();
                  }}
                  disabled={store.loadingMoreWatched}
                  loading={store.loadingMoreWatched}
                  dimmed
                />
              )}
              {/* Sliced to the most recent visibleWatched entries (this section is
                  oldest-first - see WATCHED_VISIBLE_PAGE_SIZE's comment) instead of
                  rendering every loaded entry, so this section's height stays
                  roughly constant instead of growing forever. watchedStartIndex
                  (computed above) converts the slice-local `i` back to
                  sections.watched's real index before handing it to handleToggle,
                  which reads sections[section][index] directly against the FULL
                  array - an unconverted slice-local index silently operated on a
                  totally different (much older) entry than whatever card was
                  actually tapped, corrupting watch history instead of unwatching
                  the intended episode. */}
              {sections.watched.slice(watchedStartIndex).map((card, i) => (
                <ShowCard
                  key={card.episode.id}
                  card={card}
                  onToggleWatched={() => handleToggle("watched", watchedStartIndex + i)}
                />
              ))}
            </>
          )}
          {liveTrioLoaded && (
            <>
              {sections.watchNext.length > 0 && (
                <>
                  <div ref={watchNextRef}>
                    <SectionLabel variant="pill">Watch Next</SectionLabel>
                  </div>
                  {/* Keyed by show, not episode.id: advanceEpisode/relocateBetweenActiveSections
                      replace this card in place at the same index with a different
                      episode of the same show (the common "mark watched, advance
                      to next queued episode" case) - keying by episode.id would
                      make React unmount/remount this ShowCard on every such swap,
                      the exact "destroy+recreate a node inside a scroll-anchored
                      container" pattern Checkmark.tsx's own pop-animation rewrite
                      already had to avoid for the same reason. This depends on
                      watch-list-reducers.ts's invariant that at most one live card
                      per show ever exists in this section at a time - don't
                      revert to episode.id without re-checking that still holds. */}
                  {sections.watchNext.slice(0, visibleWatchNext).map((card, i) => (
                    <ShowCard
                      key={card.show.id}
                      card={card}
                      onToggleWatched={() => handleToggle("watchNext", i)}
                      priority={i < PRIORITY_CARD_COUNT}
                    />
                  ))}
                  {sections.watchNext.length > visibleWatchNext && (
                    <ShowMoreButton onClick={() => setVisibleWatchNext((n) => n + WATCH_NEXT_PAGE_SIZE)} />
                  )}
                </>
              )}

              {sections.watchLater.length > 0 && (
                <>
                  <div ref={watchLaterRef}>
                    <SectionLabel>Haven&rsquo;t watched for a while</SectionLabel>
                  </div>
                  {/* Keyed by show, not episode.id - see the identical comment on
                      the Watch Next section above. */}
                  {sections.watchLater.slice(0, visibleWatchLater).map((card, i) => (
                    <ShowCard key={card.show.id} card={card} onToggleWatched={() => handleToggle("watchLater", i)} />
                  ))}
                  {sections.watchLater.length > visibleWatchLater && (
                    <ShowMoreButton onClick={() => setVisibleWatchLater((n) => n + SECTION_PAGE_SIZE)} />
                  )}
                </>
              )}

              {sections.notStarted.length > 0 && (
                <>
                  <div ref={notStartedRef}>
                    <SectionLabel>Not Started</SectionLabel>
                  </div>
                  {/* Keyed by show, not episode.id - see the identical comment on
                      the Watch Next section above. */}
                  {sections.notStarted.slice(0, visibleNotStarted).map((card, i) => (
                    <ShowCard key={card.show.id} card={card} onToggleWatched={() => handleToggle("notStarted", i)} />
                  ))}
                  {sections.notStarted.length > visibleNotStarted && (
                    <ShowMoreButton onClick={() => setVisibleNotStarted((n) => n + SECTION_PAGE_SIZE)} />
                  )}
                </>
              )}
            </>
          )}
        </div>
      </div>

      <RewatchModal
        open={rewatchTarget !== null}
        onClose={() => setRewatchTarget(null)}
        onRewatched={handleRewatched}
        onMarkUnwatched={handleMarkUnwatched}
      />
      <UnairedEpisodeModal open={unairedConfirm.open} onConfirm={unairedConfirm.confirm} onCancel={unairedConfirm.cancel} />
    </div>
  );
}
