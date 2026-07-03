import type { SearchResult } from "@/lib/data/types";

const CATALOG: SearchResult[] = [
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
  { id: 12, name: "The Last of Us", network: "HBO Max", year: "2023", tracked: false },
  { id: 13, name: "The Great British Bake Off", network: "Channel 4", year: "2010", tracked: false },
  { id: 14, name: "Succession", network: "HBO Max", year: "2018", tracked: false },
  { id: 15, name: "The White Lotus", network: "HBO Max", year: "2021", tracked: false },
];

export async function searchShowsMock(query: string): Promise<SearchResult[]> {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  return CATALOG.filter((show) => show.name.toLowerCase().includes(q));
}
