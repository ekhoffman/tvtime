"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { SectionLabel } from "@/components/ui/SectionLabel";
import { ShowCard } from "./ShowCard";
import { RewatchModal } from "@/components/ui/RewatchModal";
import { useWatchListStore, type SectionKey } from "@/lib/state/WatchListStore";

export function WatchListView() {
  const store = useWatchListStore();
  const { sections } = store;
  const [rewatchTarget, setRewatchTarget] = useState<number | null>(null);
  const watchNextRef = useRef<HTMLDivElement>(null);
  // Set right before an action that changes the Watched section's card count
  // (which shifts everything below it, since Watched renders above Watch Next).
  // Holds the Watch Next label's viewport position so the effect below can
  // scroll by the resulting delta and cancel that shift out.
  const pendingScrollAnchor = useRef<number | null>(null);

  useLayoutEffect(() => {
    if (sections.watched.length === 0 || sections.watchNext.length === 0) return;
    const watchNextEl = watchNextRef.current;
    if (!watchNextEl) return;
    const headerHeight = document.getElementById("tabs-header")?.offsetHeight ?? 0;
    window.scrollTo({ top: watchNextEl.offsetTop - headerHeight });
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
    <div className="px-5 pb-10 pt-3.5">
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
          <SectionLabel>Watch Later</SectionLabel>
          {sections.watchLater.map((card, i) => (
            <ShowCard key={card.episode.id} card={card} onToggleWatched={() => handleToggle("watchLater", i)} />
          ))}
        </>
      )}

      {sections.notStarted.length > 0 && (
        <>
          <SectionLabel>Not Started</SectionLabel>
          {sections.notStarted.map((card, i) => (
            <ShowCard key={card.episode.id} card={card} onToggleWatched={() => handleToggle("notStarted", i)} />
          ))}
        </>
      )}

      <RewatchModal
        open={rewatchTarget !== null}
        onClose={() => setRewatchTarget(null)}
        onRewatched={handleRewatched}
        onMarkUnwatched={handleMarkUnwatched}
      />
    </div>
  );
}
