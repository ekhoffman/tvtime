"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Badge } from "@/components/ui/Badge";
import { Checkmark } from "@/components/ui/Checkmark";
import { GlassPill } from "@/components/ui/GlassPill";
import { PosterPlaceholder } from "@/components/ui/PosterPlaceholder";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { RewatchModal } from "@/components/ui/RewatchModal";
import { OverflowMenu } from "./OverflowMenu";
import type { Show } from "@/lib/data/types";

export function ShowHeader({ show }: { show: Show }) {
  const pathname = usePathname();
  const router = useRouter();
  const isEpisodesTab = pathname.endsWith("/episodes");

  const [tracked, setTracked] = useState(true);
  const [watchedAll, setWatchedAll] = useState(show.progressPercent >= 100);
  const [menuOpen, setMenuOpen] = useState(false);
  const [rewatchOpen, setRewatchOpen] = useState(false);

  function handleShowCheckmark() {
    if (!watchedAll) {
      setWatchedAll(true);
    } else {
      setRewatchOpen(true);
    }
  }

  return (
    <div>
      <div className="relative h-[280px] shrink-0">
        <PosterPlaceholder label="SHOW BACKDROP" className="h-full w-full" />
        <div
          className="absolute inset-0"
          style={{ background: "linear-gradient(to top, var(--color-bg), rgba(0,0,0,0) 45%)" }}
        />
        <Link href="/" aria-label="Back" className="absolute left-5 top-5">
          <GlassPill size={34}>
            <svg width="9" height="15" viewBox="0 0 9 15">
              <path d="M8 1L1 7.5L8 14" stroke="#fff" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </GlassPill>
        </Link>
        <button
          type="button"
          aria-label="More options"
          onClick={() => setMenuOpen(true)}
          className="absolute right-5 top-5"
        >
          <GlassPill size={34}>
            <svg width="15" height="4" viewBox="0 0 15 4">
              <circle cx="2" cy="2" r="2" fill="#fff" />
              <circle cx="7.5" cy="2" r="2" fill="#fff" />
              <circle cx="13" cy="2" r="2" fill="#fff" />
            </svg>
          </GlassPill>
        </button>
        <div className="absolute bottom-3.5 left-5">
          <Badge variant="neutral" className="shadow-lg">
            {tracked ? "Watching" : "Not Watching"}
          </Badge>
        </div>
        <div className="absolute bottom-3.5 right-5">
          <Checkmark filled={watchedAll} size={42} onClick={handleShowCheckmark} />
        </div>
      </div>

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

      <OverflowMenu
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        tracked={tracked}
        onToggleTracked={() => {
          setTracked((t) => !t);
          setMenuOpen(false);
        }}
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
          setWatchedAll(false);
          setRewatchOpen(false);
        }}
      />
    </div>
  );
}
