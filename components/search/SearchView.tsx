"use client";

import { useEffect, useState } from "react";
import { SearchResultRow } from "./SearchResultRow";
import { searchShows } from "@/lib/data/search";
import type { SearchResult } from "@/lib/data/types";

export function SearchView() {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);

  useEffect(() => {
    let active = true;
    searchShows(query).then((r) => {
      if (active) setResults(r);
    });
    return () => {
      active = false;
    };
  }, [query]);

  function handleTrack(id: number) {
    setResults((prev) => prev.map((r) => (r.id === id ? { ...r, tracked: true } : r)));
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
          <p className="mt-8 text-center text-sm" style={{ color: "var(--color-text-secondary)" }}>
            Search TVMaze for a show to start tracking it.
          </p>
        ) : results.length === 0 ? (
          <p className="mt-8 text-center text-sm" style={{ color: "var(--color-text-secondary)" }}>
            No shows found for &ldquo;{query}&rdquo;.
          </p>
        ) : (
          results.map((result) => (
            <SearchResultRow key={result.id} result={result} onTrack={() => handleTrack(result.id)} />
          ))
        )}
      </div>
    </div>
  );
}
