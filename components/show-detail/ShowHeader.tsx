"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Badge } from "@/components/ui/Badge";
import { Checkmark } from "@/components/ui/Checkmark";
import { CircleIconButton } from "@/components/ui/CircleIconButton";
import { PosterPlaceholder } from "@/components/ui/PosterPlaceholder";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { RewatchModal } from "@/components/ui/RewatchModal";
import { OverflowMenu } from "./OverflowMenu";
import { resolveSeason, useWatchListStore } from "@/lib/state/WatchListStore";
import type { Season, Show } from "@/lib/data/types";

// Seasons with real per-episode data resolve against the shared store (so
// this always agrees with the Episodes tab); seasons with none (e.g. older,
// already fully-watched seasons with no live Watch List card) just trust
// their own declared counts, same as resolveSeason does per-season.
function isShowFullyWatched(seasons: Season[], store: ReturnType<typeof useWatchListStore>): boolean {
  return seasons.every((season) => {
    const resolved = resolveSeason(season, store);
    return resolved.watchedCount >= resolved.episodeCount;
  });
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

export function ShowHeader({ show, seasons }: { show: Show; seasons: Season[] }) {
  const pathname = usePathname();
  const router = useRouter();
  const store = useWatchListStore();
  const isEpisodesTab = pathname.endsWith("/episodes");

  const [tracked, setTracked] = useState(show.watchStatus === "Watching");
  const [menuOpen, setMenuOpen] = useState(false);
  const [rewatchOpen, setRewatchOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const sentinelRef = useRef<HTMLDivElement>(null);

  const watchedAll = isShowFullyWatched(seasons, store);

  // Once the full-size header image scrolls out of view, swap to the compact
  // sticky bar - detected via a sentinel right at the image's bottom edge
  // rather than a scroll-position threshold, so it stays correct regardless
  // of header height. Checking `boundingClientRect.top < 0` directly (rather
  // than the more common `!entry.isIntersecting`) is deliberate: it's an
  // unambiguous "scrolled above the viewport" signal, whereas isIntersecting
  // alone doesn't distinguish that from "hasn't been scrolled to yet."
  useEffect(() => {
    const el = sentinelRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => setCollapsed(entry.boundingClientRect.top < 0),
      { threshold: 0 }
    );
    observer.observe(el);
    return () => observer.disconnect();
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
    setTracked((t) => !t);
  }

  return (
    <>
      <div className="relative h-[220px] shrink-0">
        <PosterPlaceholder label="SHOW BACKDROP" className="h-full w-full" />
        <div
          className="absolute inset-0"
          style={{ background: "linear-gradient(to top, var(--color-bg), rgba(0,0,0,0) 45%)" }}
        />
        <Link href="/" aria-label="Back" className="absolute left-5 top-5">
          <CircleIconButton size={34}>
            <BackIcon />
          </CircleIconButton>
        </Link>
        <button
          type="button"
          aria-label="More options"
          onClick={() => setMenuOpen(true)}
          className="absolute right-5 top-5"
        >
          <CircleIconButton size={34}>
            <OverflowIcon />
          </CircleIconButton>
        </button>
        <button type="button" onClick={handleToggleTracked} className="absolute bottom-3.5 left-5">
          <Badge variant="neutral" className="shadow-lg">
            {tracked ? "Watching" : "Not Watching"}
          </Badge>
        </button>
        {isEpisodesTab && (
          <div className="absolute bottom-3.5 right-5">
            <Checkmark filled={watchedAll} size={34} onClick={handleShowCheckmark} />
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
          <ProgressBar percent={show.progressPercent} thickness={6} />
        </div>

        <div className="mt-4.5 flex border-b" style={{ borderColor: "var(--color-pill)" }}>
          <Link
            href={`/show/${show.id}`}
            className="flex-1 pb-2.5 text-center text-[13px] font-extrabold tracking-wide"
            style={{
              color: isEpisodesTab ? "var(--color-text-secondary)" : "var(--color-accent)",
              borderBottom: isEpisodesTab ? "none" : "2.5px solid var(--color-accent)",
            }}
          >
            ABOUT
          </Link>
          <Link
            href={`/show/${show.id}/episodes`}
            className="flex-1 pb-2.5 text-center text-[13px] font-extrabold tracking-wide"
            style={{
              color: isEpisodesTab ? "var(--color-accent)" : "var(--color-text-secondary)",
              borderBottom: isEpisodesTab ? "2.5px solid var(--color-accent)" : "none",
            }}
          >
            EPISODES
          </Link>
        </div>
      </div>

      {/* Sticky collapsed bar - always mounted so it can stick, only visible once scrolled. */}
      <div
        className="sticky top-0 z-20 px-5 pb-3.5 pt-5"
        style={{
          background: "var(--color-bg)",
          boxShadow: "0 6px 14px rgba(0,0,0,0.12)",
          display: collapsed ? "block" : "none",
        }}
      >
        <div className="flex justify-center">
          <button type="button" onClick={handleToggleTracked}>
            <Badge variant="neutral">{tracked ? "Watching" : "Not Watching"}</Badge>
          </button>
        </div>

        <div className="mt-2 flex items-center gap-1.5">
          <div className="flex w-[55px] shrink-0 justify-start">
            <Link href="/" aria-label="Back">
              <CircleIconButton size={26}>
                <BackIcon />
              </CircleIconButton>
            </Link>
          </div>
          <div className="flex-1" />
          <span className="max-w-[160px] truncate text-[15px] font-extrabold" style={{ color: "var(--color-text-primary)" }}>
            {show.name}
          </span>
          <div className="flex-1" />
          <div className="flex w-[55px] shrink-0 justify-end gap-[7px]">
            {isEpisodesTab && <Checkmark filled={watchedAll} size={26} onClick={handleShowCheckmark} />}
            <button type="button" aria-label="More options" onClick={() => setMenuOpen(true)}>
              <CircleIconButton size={24}>
                <OverflowIcon />
              </CircleIconButton>
            </button>
          </div>
        </div>

        <div className="mt-3">
          <ProgressBar percent={show.progressPercent} thickness={5} />
        </div>

        <div className="mt-3 flex">
          <Link
            href={`/show/${show.id}`}
            className="flex-1 pb-2 text-center text-xs font-extrabold tracking-wide"
            style={{
              color: isEpisodesTab ? "var(--color-text-secondary)" : "var(--color-accent)",
              borderBottom: isEpisodesTab ? "none" : "2.5px solid var(--color-accent)",
            }}
          >
            ABOUT
          </Link>
          <Link
            href={`/show/${show.id}/episodes`}
            className="flex-1 pb-2 text-center text-xs font-extrabold tracking-wide"
            style={{
              color: isEpisodesTab ? "var(--color-accent)" : "var(--color-text-secondary)",
              borderBottom: isEpisodesTab ? "2.5px solid var(--color-accent)" : "none",
            }}
          >
            EPISODES
          </Link>
        </div>
      </div>

      <OverflowMenu
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        onRemove={() => {
          setMenuOpen(false);
          router.push("/");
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
    </>
  );
}
