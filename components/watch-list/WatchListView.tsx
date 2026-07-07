"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { SectionLabel } from "@/components/ui/SectionLabel";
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

// TEMPORARY diagnostic overlay for the mobile Safari scroll-clipping bug -
// only renders when the page is loaded with ?debug=1, so it never affects
// normal usage. Remove once that bug is actually fixed; there's no
// permanent reason for this to exist otherwise.
function DebugOverlay({ lines }: { lines: string[] }) {
  return (
    <div
      className="fixed inset-x-2 bottom-2 z-50 rounded-lg p-2 font-mono text-[10px] leading-tight text-white"
      style={{ background: "rgba(0,0,0,0.85)", pointerEvents: "none" }}
    >
      {lines.map((line, i) => (
        <div key={i}>{line}</div>
      ))}
    </div>
  );
}

export function WatchListView() {
  const store = useWatchListStore();
  const { sections } = store;
  const unairedConfirm = useUnairedConfirm();
  const [rewatchTarget, setRewatchTarget] = useState<number | null>(null);
  const [debugLines, setDebugLines] = useState<string[] | null>(null);
  // The actual ?debug=1 -> localStorage sync happens in main.tsx, as early
  // as possible - this component only mounts once authenticated, and by
  // then RequireAuth's redirect to /login (a client-side navigate(), which
  // drops query params) has already happened, long after any code here
  // could have read ?debug=1 off the URL.
  const debugEnabled = typeof window !== "undefined" && localStorage.getItem("tvtime-debug") === "1";
  // False on both the server-rendered first paint and the client's initial
  // hydration pass - real content (and its since-corrected scroll position)
  // only appears once the mount effect below has actually set that position,
  // so this first frame never shows the top of Watched before jumping down.
  const [ready, setReady] = useState(false);
  const [visibleWatchNext, setVisibleWatchNext] = useState(WATCH_NEXT_PAGE_SIZE);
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

  // Tracks whether the scroll-to-target effect below is running for the
  // initial mount or because TabsChrome's "Watch List" title was tapped
  // (store.returnHomeSignal bumped) - the former should land instantly (no
  // visible animation on load), the latter reads better as a deliberate,
  // animated jump back to the top of the feed.
  const isInitialMount = useRef(true);

  useLayoutEffect(() => {
    let cancelled = false;
    const debugLog: string[] = [];

    function logDebug(label: string, extra: Record<string, string | number>) {
      if (!debugEnabled) return;
      const parts = Object.entries(extra).map(([k, v]) => `${k}=${v}`);
      debugLog.push(`[${label}] ${parts.join(" ")}`);
      setDebugLines([...debugLog]);
    }

    function scrollToTarget(behavior: ScrollBehavior, label: string, adjust = 0) {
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
        const rectTop = target.getBoundingClientRect().top;
        const targetTop = rectTop + window.scrollY;
        const scrollTarget = targetTop - headerHeight - GAP_PX + adjust;
        logDebug(label, {
          headerH: headerHeight,
          rectTop: Math.round(rectTop),
          scrollYBefore: Math.round(window.scrollY),
          scrollTarget: Math.round(scrollTarget),
          innerH: window.innerHeight,
          vvH: Math.round(window.visualViewport?.height ?? -1),
          fontsReady: typeof document !== "undefined" && "fonts" in document ? String(document.fonts.status) : "n/a",
        });
        window.scrollTo({ top: scrollTarget, behavior });
        if (debugEnabled) {
          requestAnimationFrame(() => {
            logDebug(`${label}-after`, { scrollYAfter: Math.round(window.scrollY) });
          });
        }
      } else {
        logDebug(label, { target: "none-found" });
      }
    }

    function initialScroll() {
      if (cancelled) return;
      const wasInitialMount = isInitialMount.current;
      if (wasInitialMount) {
        // iOS Chrome's address-bar chrome only visually collapses in response
        // to an actual scroll *delta* - even a programmatic one - not a
        // single teleport straight to the final position. Debug-overlay data
        // from a real device confirmed window.scrollY lands exactly on
        // target immediately, yet the chrome still rendered expanded,
        // cropping the sticky header, until the user's own next touch scroll
        // (which is a real delta) snapped it closed. Landing a few px short
        // first, then correcting up to the real target one frame later,
        // gives WebKit an actual movement to react to instead of one static
        // jump.
        scrollToTarget("auto", "initial", -6);
        requestAnimationFrame(() => scrollToTarget("auto", "initial-settle"));
      } else {
        scrollToTarget("smooth", "returnHome");
      }
      isInitialMount.current = false;
      setReady(true);

      // iOS Safari's address bar can still be mid-collapse when the scroll
      // above runs (it only starts retracting once *some* scroll - including
      // a programmatic one - has happened), which changes the effective
      // viewport a moment later and can leave that first scroll short of
      // where it needs to be, cutting into the sticky header instead of
      // clearing it, correcting itself only once the user's own next scroll
      // gesture catches it up. Re-running the same computation each time the
      // visual viewport actually finishes changing size (not just once)
      // corrects for that instead of trusting a single scroll computed
      // against a viewport that was still animating. Only wired up for the
      // real cold-load case, not a later returnHomeSignal-triggered run
      // (the address bar has long since settled well after mount by then).
      const vv = window.visualViewport;
      if (wasInitialMount && vv) {
        let corrections = 0;
        const onResize = () => {
          corrections += 1;
          scrollToTarget("auto", `correction-${corrections}`);
          if (corrections >= 3) vv.removeEventListener("resize", onResize);
        };
        vv.addEventListener("resize", onResize);
        setTimeout(() => vv.removeEventListener("resize", onResize), 1500);
      }
    }

    logDebug("mount", {
      scrollY: Math.round(window.scrollY),
      innerH: window.innerHeight,
      vvH: Math.round(window.visualViewport?.height ?? -1),
      dpr: window.devicePixelRatio,
      scrollRestoration: "scrollRestoration" in window.history ? window.history.scrollRestoration : "n/a",
    });

    // Waiting for document.fonts.ready before measuring headerHeight matters
    // on a real network connection: main.tsx self-hosts the header's font so
    // it's registered synchronously, but the actual woff2 file is still a
    // real (non-instant) network fetch - measuring offsetHeight before it
    // arrives gets the fallback font's (shorter) metrics, under-measuring
    // the header and over-scrolling past it, clipping the sticky header
    // instead of clearing it. Only matters for the initial mount's cold
    // load - by the time a later returnHomeSignal-triggered run happens,
    // fonts have long since loaded, and fonts.ready resolves on the very
    // next microtask regardless, so this adds no real delay there. The
    // `ready` flag's skeleton overlay hides the page in the meantime, same
    // as it always did while this effect hadn't run yet.
    if (typeof document !== "undefined" && "fonts" in document) {
      document.fonts.ready.then(initialScroll);
    } else {
      initialScroll();
    }

    // Runs once on mount, and again every time store.returnHomeSignal is
    // bumped (TabsChrome's "Watch List" title tap) - deliberately not
    // depending on `sections` itself, so marking something watched elsewhere
    // doesn't also yank the scroll position back to Watch Next.
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store.returnHomeSignal]);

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
      // A Watch List card's episode is always already-aired in practice (see
      // getWatchListSections), but this still routes through the shared
      // guard for consistency with Show Detail/the Episode Sheet.
      unairedConfirm.guard(hasAired(card.episode.airdate), () => {
        captureScrollAnchor();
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
          <ShowMoreButton
            onClick={() => store.loadMoreWatched()}
            disabled={store.loadingMoreWatched}
            loading={store.loadingMoreWatched}
            dimmed
          />
        )}
        {sections.watched.map((card, i) => (
          <ShowCard key={card.episode.id} card={card} onToggleWatched={() => handleToggle("watched", i)} />
        ))}

        {sections.watchNext.length > 0 && (
          <>
            <div ref={watchNextRef}>
              <SectionLabel variant="pill">Watch Next</SectionLabel>
            </div>
            {sections.watchNext.slice(0, visibleWatchNext).map((card, i) => (
              <ShowCard
                key={card.episode.id}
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
            {sections.watchLater.slice(0, visibleWatchLater).map((card, i) => (
              <ShowCard key={card.episode.id} card={card} onToggleWatched={() => handleToggle("watchLater", i)} />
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
            {sections.notStarted.slice(0, visibleNotStarted).map((card, i) => (
              <ShowCard key={card.episode.id} card={card} onToggleWatched={() => handleToggle("notStarted", i)} />
            ))}
            {sections.notStarted.length > visibleNotStarted && (
              <ShowMoreButton onClick={() => setVisibleNotStarted((n) => n + SECTION_PAGE_SIZE)} />
            )}
          </>
        )}

        <RewatchModal
          open={rewatchTarget !== null}
          onClose={() => setRewatchTarget(null)}
          onRewatched={handleRewatched}
          onMarkUnwatched={handleMarkUnwatched}
        />
        <UnairedEpisodeModal open={unairedConfirm.open} onConfirm={unairedConfirm.confirm} onCancel={unairedConfirm.cancel} />
      </div>
      {debugEnabled && debugLines && <DebugOverlay lines={debugLines} />}
    </div>
  );
}
