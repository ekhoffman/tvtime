"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Checkmark } from "@/components/ui/Checkmark";
import { GlassPill } from "@/components/ui/GlassPill";
import { PosterPlaceholder } from "@/components/ui/PosterPlaceholder";
import { RewatchModal } from "@/components/ui/RewatchModal";
import { DotsCarousel } from "./DotsCarousel";
import { episodeCode } from "@/lib/mock/format";
import { getAdjacentEpisodeIds } from "@/lib/data/episodes";
import type { EpisodeDetail } from "@/lib/data/types";

function formatAirdate(iso: string) {
  return new Date(iso + "T00:00:00").toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function EpisodeSheetContent({ episode }: { episode: EpisodeDetail }) {
  const router = useRouter();
  const [watched, setWatched] = useState(episode.watched);
  const [watchCount, setWatchCount] = useState(episode.watchCount);
  const [rewatchOpen, setRewatchOpen] = useState(false);

  const { prevId, nextId } = getAdjacentEpisodeIds(episode);
  const activeIndex = episode.seasonEpisodeIds.indexOf(episode.id);

  function handleCheckmarkTap() {
    if (!watched) {
      setWatched(true);
    } else {
      setRewatchOpen(true);
    }
  }

  const watchedLabel = watched ? (watchCount > 1 ? `Rewatched ×${watchCount}` : "Watched") : "Not watched";

  return (
    <>
      <DotsCarousel count={episode.seasonEpisodeIds.length} activeIndex={activeIndex} />

      <div className="relative h-[220px] shrink-0">
        <PosterPlaceholder label="EPISODE STILL" className="h-full w-full" />
        <div
          className="absolute inset-0"
          style={{ background: "linear-gradient(to top, rgba(0,0,0,0.75), rgba(0,0,0,0) 55%)" }}
        />
        {prevId && (
          <button
            type="button"
            aria-label="Previous episode"
            onClick={() => router.replace(`/episode/${prevId}`)}
            className="absolute left-3 top-1/2 -translate-y-1/2"
          >
            <GlassPill size={34}>
              <svg width="9" height="15" viewBox="0 0 9 15">
                <path d="M8 1L1 7.5L8 14" stroke="#fff" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </GlassPill>
          </button>
        )}
        {nextId && (
          <button
            type="button"
            aria-label="Next episode"
            onClick={() => router.replace(`/episode/${nextId}`)}
            className="absolute right-3 top-1/2 -translate-y-1/2"
          >
            <GlassPill size={34}>
              <svg width="9" height="15" viewBox="0 0 9 15">
                <path d="M1 1L8 7.5L1 14" stroke="#fff" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </GlassPill>
          </button>
        )}
        <div className="absolute inset-x-5 bottom-4 flex flex-col gap-2">
          <GlassPill size={26} className="w-fit rounded-full px-2.5">
            <span className="whitespace-nowrap text-[11px] font-extrabold text-white">{episode.showName}</span>
          </GlassPill>
          <span className="font-mono text-[13px] text-white/85">
            {episodeCode(episode.seasonNumber, episode.episodeNumber)}
          </span>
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
          setWatchCount((c) => c + 1);
          setRewatchOpen(false);
        }}
        onMarkUnwatched={() => {
          setWatched(false);
          setWatchCount(1);
          setRewatchOpen(false);
        }}
      />
    </>
  );
}
