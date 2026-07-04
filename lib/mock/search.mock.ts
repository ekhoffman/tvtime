import type { SearchResult } from "@/lib/data/types";
import { SHOW_CATALOG } from "@/lib/mock/show-catalog.mock";

export async function searchShowsMock(query: string): Promise<SearchResult[]> {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  return SHOW_CATALOG.filter((show) => show.name.toLowerCase().includes(q));
}
