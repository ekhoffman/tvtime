"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { SectionLabel } from "@/components/ui/SectionLabel";
import { ShowCard } from "./ShowCard";
import { WatchListCardSkeleton } from "./WatchListCardSkeleton";
import { RewatchModal } from "@/components/ui/RewatchModal";
import { useWatchListStore, type SectionKey } from "@/lib/state/WatchListStore";

// Enough to fill a typical phone viewport without over-rendering.
const SKELETON_COUNT = 6;

// Watch Later/Not Started are already fully computed server-side (cheap -
// bounded by tracked-show count, unlike Watched which is bounded by total
// episode history and genuinely needs server-side pagination). Rendering
// hundreds of ShowCards at once was the real cause of a 40s+ page load once
// real data revealed how large these sections get, so this caps how much of
// the already-fetched list gets turned into DOM initially, revealing more
// client-side (no extra request) as the user asks for it.
const SECTION_PAGE_SIZE = 20;

export function WatchListView() {
  const store = useWatchListStore();
  const { sections } = store;
  const [rewatchTarget, setRewatchTarget] = useState<number | null>(null);
  // False on both the server-rendered first paint and the client's initial
  // hydration pass - real content (and its since-corrected scroll position)
  // only appears once the mount effect below has actually set that position,
  // so this first frame never shows the top of Watched before jumping down.
  const [ready, setReady] = useState(false);
  const [visibleWatchLater, setVisibleWatchLater] = useState(SECTION_PAGE_SIZE);
  const [visibleNotStarted, setVisibleNotStarted] = useState(SECTION_PAGE_SIZE);
  const watchNextRef = useRef<HTMLDivElement>(null);
  const watchLaterRef = useRef<HTMLDivElement>(null);
  const notStartedRef = useRef<HTMLDivElement>(null);
  // Set right before an action that changes the Watched section's card count
  // (which shifts everything below it, since Watched renders above Watch Next).
  // Holds the Watch Next label's viewport position so the effect below can
  // scroll by the resulting delta and cancel that shift out.
  const pendingScrollAnchor = useRef<number | null>(null);

  useLayoutEffect(() => {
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
    if (target) {
      const headerHeight = document.getElementById("tabs-header")?.offsetHeight ?? 0;
      // The target's own top has zero margin (SectionLabel only ever has
      // bottom spacing - see its comment), so without this the label lands
      // flush against the tab controls with no gap, unlike every other gap in
      // the list. GAP_PX matches ShowCard/SectionLabel's mb-2/pb-2 rhythm.
      const GAP_PX = 8;
      // getBoundingClientRect + scrollY, not offsetTop: offsetTop is relative
      // to the nearest positioned ancestor, which the "relative" wrapper
      // below (for the skeleton overlay) now is - that silently made this
      // measure distance from the wrapper's own top instead of the page's,
      // under-scrolling and leaving Watched cards showing above Watch Next.
      // getBoundingClientRect is always viewport-relative regardless of any
      // positioned ancestors in between, so this is immune to that class of bug.
      const targetTop = target.getBoundingClientRect().top + window.scrollY;
      window.scrollTo({ top: targetTop - headerHeight - GAP_PX });
    }
    // Deliberately synchronous, not deferred to a follow-up effect: this has
    // to land before the browser's first paint, which is exactly what
    // useLayoutEffect guarantees for a same-tick setState - see the ready
    // flag's own comment above and its use in the render below.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setReady(true);
    // Intentionally run only once on mount, to land on the initial scroll position.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useLayoutEffect(() => {
    const anchorBefore = pendingScrollAnchor.current;
    if (anchorBefore === null) return;
    pendingScrollAnchor.current = null;
    const anchorAfter = watchNextRef.current?.getBoundingClientRect().top;
    if (anchorAfter === undefined) return;
    window.scrollBy(0, anchorAfter - anchorBefore);
  }, [sections]);

  function captureScrollAnchor() {
    pendingScrollAnchor.current = watchNextRef.current?.getBoundingClientRect().top ?? null;
  }

  function handleToggle(section: SectionKey, index: number) {
    const card = sections[section][index];
    if (!card.watched) {
      captureScrollAnchor();
      store.markWatched(section, index);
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
    captureScrollAnchor();
    store.markUnwatched(rewatchTarget);
    setRewatchTarget(null);
  }

  const isEmpty =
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
    <div className="relative">
      {/* Skeleton overlay for the single frame (SSR paint through the mount
          effect above) before scroll position is corrected - the real
          content below is always mounted (not conditionally rendered) so its
          section refs are valid for that effect to measure, just hidden via
          visibility rather than removed from layout. */}
      {!ready && (
        <div className="absolute inset-0 px-5 pb-10 pt-3.5">
          {Array.from({ length: SKELETON_COUNT }, (_, i) => (
            <WatchListCardSkeleton key={i} />
          ))}
        </div>
      )}
      <div className="px-5 pb-10 pt-3.5" style={{ visibility: ready ? "visible" : "hidden" }}>
        {sections.hasMoreWatched && (
          // Older watched episodes live above (scroll up from) what's currently
          // loaded, since this section is oldest-first with the most recent at
          // the bottom - so "load more" belongs at the top, not the bottom.
          <button
            type="button"
            onClick={() => store.loadMoreWatched()}
            disabled={store.loadingMoreWatched}
            className="mb-2 w-full rounded-card py-2.5 text-center text-sm font-bold disabled:opacity-60"
            style={{ background: "var(--color-card)", color: "var(--color-text-secondary)" }}
          >
            {store.loadingMoreWatched ? "Loading…" : "Load earlier watched episodes"}
          </button>
        )}
        {sections.watched.map((card, i) => (
          <ShowCard key={card.episode.id} card={card} onToggleWatched={() => handleToggle("watched", i)} />
        ))}

        {sections.watchNext.length > 0 && (
          <>
            <div ref={watchNextRef}>
              <SectionLabel variant="pill">Watch Next</SectionLabel>
            </div>
            {sections.watchNext.map((card, i) => (
              <ShowCard key={card.episode.id} card={card} onToggleWatched={() => handleToggle("watchNext", i)} />
            ))}
          </>
        )}

        {sections.watchLater.length > 0 && (
          <>
            <div ref={watchLaterRef}>
              <SectionLabel>Haven&rsquo;t watched for a while</SectionLabel>
            </div>
            {sections.watchLater.slice(0, visibleWatchLater).map((card, i) => (
              <ShowCard key={card.episode.id} card={card} onToggleWatched={() => handleToggle("watchLater", i)} />
            ))}
            {sections.watchLater.length > visibleWatchLater && (
              <button
                type="button"
                onClick={() => setVisibleWatchLater((n) => n + SECTION_PAGE_SIZE)}
                className="mb-2 w-full rounded-card py-2.5 text-center text-sm font-bold"
                style={{ background: "var(--color-card)", color: "var(--color-text-secondary)" }}
              >
                Show more
              </button>
            )}
          </>
        )}

        {sections.notStarted.length > 0 && (
          <>
            <div ref={notStartedRef}>
              <SectionLabel>Not Started</SectionLabel>
            </div>
            {sections.notStarted.slice(0, visibleNotStarted).map((card, i) => (
              <ShowCard key={card.episode.id} card={card} onToggleWatched={() => handleToggle("notStarted", i)} />
            ))}
            {sections.notStarted.length > visibleNotStarted && (
              <button
                type="button"
                onClick={() => setVisibleNotStarted((n) => n + SECTION_PAGE_SIZE)}
                className="mb-2 w-full rounded-card py-2.5 text-center text-sm font-bold"
                style={{ background: "var(--color-card)", color: "var(--color-text-secondary)" }}
              >
                Show more
              </button>
            )}
          </>
        )}

        <RewatchModal
          open={rewatchTarget !== null}
          onClose={() => setRewatchTarget(null)}
          onRewatched={handleRewatched}
          onMarkUnwatched={handleMarkUnwatched}
        />
      </div>
    </div>
  );
}
