"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { SearchResultRow } from "./SearchResultRow";
import { SearchResultSkeleton } from "./SearchResultSkeleton";
import { SectionLabel } from "@/components/ui/SectionLabel";
import { ErrorBanner } from "@/components/ui/ErrorBanner";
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
  const inputRef = useRef<HTMLInputElement>(null);
  const [results, setResults] = useState<SearchResult[]>([]);
  const [popularCandidates, setPopularCandidates] = useState<SearchResult[] | null>(null);
  // The query `results` actually corresponds to - lets the render below tell
  // "haven't searched this query yet (still typing/debouncing/in flight)"
  // apart from "confirmed zero results", instead of the leftover `results`
  // from the previous completed search reading as a false "No shows found"
  // for whatever's been typed since.
  const [resultsQuery, setResultsQuery] = useState("");
  const [searchError, setSearchError] = useState(false);
  const [popularError, setPopularError] = useState(false);
  const [popularRetryToken, setPopularRetryToken] = useState(0);
  const [searchRetryToken, setSearchRetryToken] = useState(0);
  const [trackError, setTrackError] = useState<SearchResult | null>(null);

  // The tab switch to Search is a client-side navigation, not a fresh mount
  // of TabsLayout's shared scroll container (see its comment) - without
  // this, switching tabs while scrolled down on the Watch List (e.g. down at
  // Watch Next) leaves Search opening at that same scroll position, its own
  // top hidden above the fold.
  useEffect(() => {
    document.getElementById("tab-scroll-container")?.scrollTo(0, 0);
  }, []);

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) return;

    let active = true;
    // Intentional: clear a previous query's error immediately rather than
    // waiting on this query's own result, same as ShowLayout's reset-on-id-
    // change pattern.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSearchError(false);
    // Debounced: searchShows now hits TVMaze's real (rate-limited) API rather
    // than filtering an in-memory mock, so firing on every keystroke risks
    // spamming requests for a single search.
    const timeout = setTimeout(() => {
      searchShows(query, userId)
        .then((r) => {
          if (!active) return;
          setResults(r);
          setResultsQuery(trimmed);
        })
        .catch(() => {
          if (active) setSearchError(true);
        });
    }, 300);
    return () => {
      active = false;
      clearTimeout(timeout);
    };
  }, [query, userId, searchRetryToken]);

  const trimmedQuery = query.trim();
  const searching = trimmedQuery !== "" && trimmedQuery !== resultsQuery && !searchError;

  useEffect(() => {
    let active = true;
    // Intentional: clear the previous attempt's error immediately on retry,
    // same reasoning as the search effect above.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPopularError(false);
    getPopularShowCandidates(userId)
      .then((r) => {
        if (!active) return;
        // Reconcile the store with each candidate's real tracked status up
        // front - isShowTracked's own bookkeeping only covers sections
        // already loaded client-side (the live trio + whichever page of
        // Watched history has been fetched), so without this a show tracked
        // outside those reads as untracked here until the user happens to
        // visit its Show Detail page directly (same fix ShowHeader and
        // EpisodeSheetContent apply on their own mount).
        r.forEach((candidate) => store.reconcileTrackedFromServer(candidate.id, candidate.tracked));
        setPopularCandidates(r);
      })
      .catch(() => {
        if (active) setPopularError(true);
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, popularRetryToken]);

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
    setTrackError(null);
    if (result.tracked) {
      setResultTrackedFlag(result.id, false);
      store.removeShowFromActive(result.id);
      return;
    }

    setResultTrackedFlag(result.id, true);
    try {
      const seasons = await getSeasons(result.id, userId);
      const resume = findResumePoint(seasons, store);
      if (resume) {
        store.addShowToNotStarted(result, resume.episode, resume.upcoming);
      } else {
        store.trackShowOnly(result.id);
      }
    } catch {
      // Revert the optimistic "tracked" flip - without this, a failed
      // getSeasons call left the UI showing the show as tracked while the
      // store never actually gained it, so untrack would fail silently on
      // an already-orphaned checkmark. Keep the original (untracked) result
      // around so the retry button can re-attempt the exact same action.
      setResultTrackedFlag(result.id, false);
      setTrackError({ ...result, tracked: false });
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
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search shows"
            aria-label="Search shows"
            className="w-full bg-transparent text-[15px] font-semibold outline-none"
            style={{ color: "var(--color-text-primary)" }}
          />
          {query !== "" && (
            <button
              type="button"
              aria-label="Clear search"
              // Keeps the input focused (and the mobile keyboard up) through
              // the tap, so clearing reads as "start over" rather than
              // dismissing the search entirely.
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                setQuery("");
                inputRef.current?.focus();
              }}
              className="-my-1 -mr-1.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full"
            >
              <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
                <circle cx="8" cy="8" r="8" fill="var(--color-text-secondary)" />
                <line x1="5.5" y1="5.5" x2="10.5" y2="10.5" stroke="var(--color-card)" strokeWidth="1.6" strokeLinecap="round" />
                <line x1="10.5" y1="5.5" x2="5.5" y2="10.5" stroke="var(--color-card)" strokeWidth="1.6" strokeLinecap="round" />
              </svg>
            </button>
          )}
        </div>
      </div>

      <div className="px-5 pb-10 pt-3.5">
        {trackError && (
          <div className="mb-3.5">
            <ErrorBanner message={`Couldn't track ${trackError.name}.`} onRetry={() => handleToggleTracked(trackError)} />
          </div>
        )}
        {trimmedQuery === "" ? (
          <>
            <SectionLabel>Popular Shows</SectionLabel>
            {popularError ? (
              <ErrorBanner message="Couldn't load Popular Shows." onRetry={() => setPopularRetryToken((t) => t + 1)} />
            ) : popularCandidates !== null ? (
              visiblePopularShows.map((result) => (
                <SearchResultRow key={result.id} result={result} onToggleTracked={() => handleToggleTracked(result)} />
              ))
            ) : (
              Array.from({ length: POPULAR_SKELETON_COUNT }, (_, i) => <SearchResultSkeleton key={i} />)
            )}
          </>
        ) : searchError ? (
          <ErrorBanner message="Couldn't search shows." onRetry={() => setSearchRetryToken((t) => t + 1)} />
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
