"use client";

import { useEffect, useState } from "react";
import { SearchResultRow } from "./SearchResultRow";
import { SectionLabel } from "@/components/ui/SectionLabel";
import { searchShows } from "@/lib/data/search";
import { getPopularShows } from "@/lib/data/popular-shows";
import { getSeasons } from "@/lib/data/shows";
import { findResumePoint, useWatchListStore } from "@/lib/state/WatchListStore";
import type { SearchResult } from "@/lib/data/types";

export function SearchView() {
  const store = useWatchListStore();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [popularShows, setPopularShows] = useState<SearchResult[]>([]);

  useEffect(() => {
    let active = true;
    searchShows(query).then((r) => {
      if (active) setResults(r);
    });
    return () => {
      active = false;
    };
  }, [query]);

  useEffect(() => {
    let active = true;
    getPopularShows().then((r) => {
      if (active) setPopularShows(r);
    });
    return () => {
      active = false;
    };
  }, []);

  // Marking a show tracked from Search actually adds it to the Watch List
  // (Not Started, starting at its first unwatched episode) rather than just
  // flipping the button's own display state, the same way Show Detail's
  // Watching toggle does - findResumePoint naturally resolves to episode 1
  // for a show with no watch history yet, so no special-casing is needed.
  async function handleTrack(result: SearchResult) {
    setResults((prev) => prev.map((r) => (r.id === result.id ? { ...r, tracked: true } : r)));
    setPopularShows((prev) => prev.map((r) => (r.id === result.id ? { ...r, tracked: true } : r)));
    const seasons = await getSeasons(result.id);
    const resume = findResumePoint(seasons, store);
    if (resume) {
      store.addShowToNotStarted(result, resume.episode, resume.upcoming);
    }
  }

  return (
    <div>
      <div className="px-5 pb-1 pt-3.5">
        <div
          className="flex items-center gap-2 rounded-chip px-3.5 py-3"
          style={{ background: "var(--color-card)" }}
        >
          <svg width="15" height="15" viewBox="0 0 15 15" className="shrink-0">
            <circle cx="6.2" cy="6.2" r="5" stroke="var(--color-text-secondary)" strokeWidth="1.8" fill="none" />
            <line x1="10" y1="10" x2="14" y2="14" stroke="var(--color-text-secondary)" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search shows"
            className="w-full bg-transparent text-[15px] font-semibold outline-none"
            style={{ color: "var(--color-text-primary)" }}
          />
        </div>
      </div>

      <div className="px-5 pb-10 pt-3.5">
        {query.trim() === "" ? (
          <>
            <SectionLabel>Popular Shows</SectionLabel>
            {popularShows.map((result) => (
              <SearchResultRow key={result.id} result={result} onTrack={() => handleTrack(result)} />
            ))}
          </>
        ) : results.length === 0 ? (
          <p className="mt-8 text-center text-sm" style={{ color: "var(--color-text-secondary)" }}>
            No shows found for &ldquo;{query}&rdquo;.
          </p>
        ) : (
          results.map((result) => (
            <SearchResultRow key={result.id} result={result} onTrack={() => handleTrack(result)} />
          ))
        )}
      </div>
    </div>
  );
}
