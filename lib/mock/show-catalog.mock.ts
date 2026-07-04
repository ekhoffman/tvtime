import type { SearchResult } from "@/lib/data/types";

// Single source of truth for basic show identity (id/name/network/year/
// tracked) - shared by search.mock.ts, popular-shows.mock.ts, and
// shows.mock.ts, which each used to hand-retype these same 15 shows'
// identity fields independently (a real drift risk, even though all three
// still happened to agree before this consolidation).
export const SHOW_CATALOG: SearchResult[] = [
  { id: 1, name: "Fleabag", network: "Amazon Prime", year: "2016", tracked: true },
  { id: 2, name: "The Bear", network: "FX", year: "2022", tracked: true },
  { id: 3, name: "Severance", network: "Apple TV+", year: "2022", tracked: true },
  { id: 4, name: "The Pitt", network: "HBO Max", year: "2025", tracked: true },
  { id: 5, name: "Slow Horses", network: "Apple TV+", year: "2022", tracked: true },
  { id: 6, name: "Hacks", network: "HBO Max", year: "2021", tracked: true },
  { id: 7, name: "The Diplomat", network: "Netflix", year: "2023", tracked: true },
  { id: 8, name: "Fargo", network: "FX", year: "2014", tracked: true },
  { id: 9, name: "Ted Lasso", network: "Apple TV+", year: "2020", tracked: true },
  { id: 10, name: "Andor", network: "Disney+", year: "2022", tracked: true },
  { id: 11, name: "Shrinking", network: "Apple TV+", year: "2023", tracked: true },
  // Untracked shows - reachable only via Search, not part of the Watch List yet.
  { id: 12, name: "The Last of Us", network: "HBO Max", year: "2023", tracked: false },
  { id: 13, name: "The Great British Bake Off", network: "Channel 4", year: "2010", tracked: false },
  { id: 14, name: "Succession", network: "HBO Max", year: "2018", tracked: false },
  { id: 15, name: "The White Lotus", network: "HBO Max", year: "2021", tracked: false },
];

export function getCatalogEntry(id: number): SearchResult {
  const entry = SHOW_CATALOG.find((s) => s.id === id);
  if (!entry) throw new Error(`No catalog entry for show id ${id}`);
  return entry;
}
