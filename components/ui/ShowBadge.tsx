"use client";

import Link from "next/link";
import { Badge } from "./Badge";

// The show-name pill used on Watch List cards and similar - always links to
// Show Detail. Stops click propagation so it can be safely nested inside a
// card whose body has its own tap target (e.g. opening an episode) without
// both navigations firing. Only ever used in Watch List contexts, where the
// show is by definition tracked, so it always defaults into the Episodes tab.
export function ShowBadge({ showId, name }: { showId: number; name: string }) {
  return (
    <Link href={`/show/${showId}/episodes`} onClick={(e) => e.stopPropagation()} className="shrink-0">
      <Badge variant="chip">{name}</Badge>
    </Link>
  );
}
