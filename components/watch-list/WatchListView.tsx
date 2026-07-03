"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { SectionLabel } from "@/components/ui/SectionLabel";
import { ShowCard } from "./ShowCard";
import { RewatchModal } from "@/components/ui/RewatchModal";
import type { WatchListCard, WatchListSections } from "@/lib/data/types";

type SectionKey = keyof WatchListSections;

// Marking an unwatched card watched isn't a simple relocation: it logs a history
// entry into `watched` AND either replaces the card in place (next queued episode)
// or removes it (queue exhausted) from its origin section.
function advanceEpisode(sections: WatchListSections, section: SectionKey, index: number): WatchListSections {
  const current = sections[section][index];
  // badge (LATEST/NEW) describes the episode/season that was just current, not
  // history - clear it so it doesn't linger on the archived Watched entry.
  const watchedEntry: WatchListCard = { ...current, watched: true, upcomingEpisodes: [], badge: null };

  const origin = sections[section];
  let nextOrigin: WatchListCard[];
  if (current.upcomingEpisodes.length > 0) {
    const [next, ...rest] = current.upcomingEpisodes;
    const replacement: WatchListCard = {
      show: current.show,
      episode: next,
      watched: false,
      watchCount: 1,
      upcomingEpisodes: rest,
      badge: null,
    };
    nextOrigin = origin.map((c, i) => (i === index ? replacement : c));
  } else {
    nextOrigin = origin.filter((_, i) => i !== index);
  }

  // Appended (not prepended): the newest watch sits at the bottom of Watched,
  // closest to Watch Next, rather than at the top.
  return { ...sections, [section]: nextOrigin, watched: [...sections.watched, watchedEntry] };
}

const LIVE_SECTIONS: SectionKey[] = ["watchNext", "watchLater", "notStarted"];

// The inverse of advanceEpisode: unwatching a history entry either rewinds an
// already-live card for that show (putting its current episode back at the
// front of the queue and surfacing the unwatched one), or - if no live card
// exists for that show right now - restores it directly as a new one.
function unwatchEpisode(sections: WatchListSections, watchedIndex: number): WatchListSections {
  const entry = sections.watched[watchedIndex];
  const nextWatched = sections.watched.filter((_, i) => i !== watchedIndex);

  for (const key of LIVE_SECTIONS) {
    const idx = sections[key].findIndex((c) => c.show.id === entry.show.id);
    if (idx === -1) continue;
    const existing = sections[key][idx];
    const rewound: WatchListCard = {
      ...existing,
      episode: entry.episode,
      upcomingEpisodes: [existing.episode, ...existing.upcomingEpisodes],
      watched: false,
      watchCount: 1,
      badge: null,
    };
    const nextList = sections[key].map((c, i) => (i === idx ? rewound : c));
    return { ...sections, watched: nextWatched, [key]: nextList };
  }

  // No live card for this show anywhere - simplification: always restore into
  // Watch Next (Watch List vs. Watch Later placement is a recency-window rule
  // that depends on real watch history/dates, not available in local mock state).
  const restored: WatchListCard = {
    show: entry.show,
    episode: entry.episode,
    watched: false,
    watchCount: 1,
    upcomingEpisodes: [],
    badge: null,
  };
  return { ...sections, watched: nextWatched, watchNext: [restored, ...sections.watchNext] };
}

export function WatchListView({ initial }: { initial: WatchListSections }) {
  const [sections, setSections] = useState(initial);
  const [rewatchTarget, setRewatchTarget] = useState<{ section: SectionKey; index: number } | null>(null);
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
      setSections((prev) => advanceEpisode(prev, section, index));
    } else {
      setRewatchTarget({ section, index });
    }
  }

  function handleRewatched() {
    if (!rewatchTarget) return;
    setSections((prev) => {
      const card = prev[rewatchTarget.section][rewatchTarget.index];
      const updated = { ...card, watchCount: card.watchCount + 1 };
      const list = [...prev[rewatchTarget.section]];
      list[rewatchTarget.index] = updated;
      return { ...prev, [rewatchTarget.section]: list };
    });
    setRewatchTarget(null);
  }

  function handleMarkUnwatched() {
    if (!rewatchTarget) return;
    captureScrollAnchor();
    setSections((prev) => unwatchEpisode(prev, rewatchTarget.index));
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
