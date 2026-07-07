"use client";

import { useEffect, useMemo, useState } from "react";
import { SearchResultRow } from "./SearchResultRow";
import { SearchResultSkeleton } from "./SearchResultSkeleton";
import { SectionLabel } from "@/components/ui/SectionLabel";
import { searchShows } from "@/lib/data/search";
import { getPopularShowCandidates } from "@/lib/data/popular-shows";
import { getSeasons } from "@/lib/data/shows";
import { findResumePoint, useWatchListStore } from "@/lib/state/WatchListStore";
import { useUser } from "@/lib/state/UserProvider";
import type { SearchResult } from "@/lib/data/types";

// Enough to fill a typical phone viewport without over-rendering - same
// reasoning as WatchListView's own skeleton count, not tied to how many
// Popular Shows results actually come back.
const POPULAR_SKELETON_COUNT = 6;
// How many Popular Shows candidates to actually display, after excluding
// whatever the user already tracks - see getPopularShowCandidates' comment
// for why the fetched candidate list is longer than this.
const POPULAR_DISPLAY_COUNT = 10;

export function SearchView() {
  const { id: userId } = useUser();
  const store = useWatchListStore();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [popularCandidates, setPopularCandidates] = useState<SearchResult[] | null>(null);
  // The query `results` actually corresponds to - lets the render below tell
  // "haven't searched this query yet (still typing/debouncing/in flight)"
  // apart from "confirmed zero results", instead of the leftover `results`
  // from the previous completed search reading as a false "No shows found"
  // for whatever's been typed since.
  const [resultsQuery, setResultsQuery] = useState("");

  // The tab switch to Search is a client-side navigation, not a full page
  // load - the browser doesn't reset window scroll on its own for that (see
  // ShowHeader's identical fix), so without this, switching tabs while
  // scrolled down on the Watch List (e.g. down at Watch Next) leaves Search
  // opening at that same scroll position, its own top hidden behind the
  // sticky tab header.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) return;

    let active = true;
    // Debounced: searchShows now hits TVMaze's real (rate-limited) API rather
    // than filtering an in-memory mock, so firing on every keystroke risks
    // spamming requests for a single search.
    const timeout = setTimeout(() => {
      searchShows(query, userId).then((r) => {
        if (active) {
          setResults(r);
          setResultsQuery(trimmed);
        }
      });
    }, 300);
    return () => {
      active = false;
      clearTimeout(timeout);
    };
  }, [query, userId]);

  const trimmedQuery = query.trim();
  const searching = trimmedQuery !== "" && trimmedQuery !== resultsQuery;

  useEffect(() => {
    let active = true;
    getPopularShowCandidates(userId).then((r) => {
      if (active) setPopularCandidates(r);
    });
    return () => {
      active = false;
    };
  }, [userId]);

  // Excluding already-tracked shows here (against live store state) rather
  // than baking it into the cached fetch means tracking one of these shows
  // makes it disappear from the shelf immediately, in this same session -
  // no need to re-fetch or invalidate the candidate cache for that to work.
  const visiblePopularShows = useMemo(
    () => (popularCandidates ?? []).filter((c) => !store.isShowTracked(c.id)).slice(0, POPULAR_DISPLAY_COUNT),
    [popularCandidates, store],
  );

  function setResultTrackedFlag(id: number, tracked: boolean) {
    setResults((prev) => prev.map((r) => (r.id === id ? { ...r, tracked } : r)));
  }

  // Toggling tracked from Search mirrors Show Detail's Watching toggle:
  // tracking adds the show to the Watch List (Not Started, starting at its
  // first unwatched episode - findResumePoint naturally resolves to episode 1
  // for a show with no watch history yet), untracking removes it the same
  // way the overflow menu's Remove action does.
  async function handleToggleTracked(result: SearchResult) {
    if (result.tracked) {
      setResultTrackedFlag(result.id, false);
      store.removeShowFromActive(result.id);
      return;
    }

    setResultTrackedFlag(result.id, true);
    const seasons = await getSeasons(result.id, userId);
    const resume = findResumePoint(seasons, store);
    if (resume) {
      store.addShowToNotStarted(result, resume.episode, resume.upcoming);
    } else {
      store.trackShowOnly(result.id);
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
            aria-label="Search shows"
            className="w-full bg-transparent text-[15px] font-semibold outline-none"
            style={{ color: "var(--color-text-primary)" }}
          />
        </div>
      </div>

      <div className="px-5 pb-10 pt-3.5">
        {trimmedQuery === "" ? (
          <>
            <SectionLabel>Popular Shows</SectionLabel>
            {popularCandidates !== null
              ? visiblePopularShows.map((result) => (
                  <SearchResultRow key={result.id} result={result} onToggleTracked={() => handleToggleTracked(result)} />
                ))
              : Array.from({ length: POPULAR_SKELETON_COUNT }, (_, i) => <SearchResultSkeleton key={i} />)}
          </>
        ) : searching ? (
          <>
            <SearchResultSkeleton />
            <SearchResultSkeleton />
            <SearchResultSkeleton />
          </>
        ) : results.length === 0 ? (
          <p className="mt-8 text-center text-sm" style={{ color: "var(--color-text-secondary)" }}>
            No shows found for &ldquo;{query}&rdquo;.
          </p>
        ) : (
          results.map((result) => (
            <SearchResultRow key={result.id} result={result} onToggleTracked={() => handleToggleTracked(result)} />
          ))
        )}
      </div>
    </div>
  );
}
