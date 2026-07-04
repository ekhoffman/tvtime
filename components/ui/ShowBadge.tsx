"use client";

import Link from "next/link";
import { Badge } from "./Badge";

// The show-name pill used on Watch List cards, the Episode Sheet, and
// similar - always links to Show Detail. Stops click propagation so it can
// be safely nested inside a card whose body has its own tap target (e.g.
// opening an episode) without both navigations firing. Defaults to the
// Episodes tab (correct for Watch List contexts, where the show is by
// definition tracked); callers reachable for untracked shows too (e.g. the
// Episode Sheet, reachable from Search) pass an explicit `href`.
export function ShowBadge({
  showId,
  name,
  href,
  className = "",
}: {
  showId: number;
  name: string;
  href?: string;
  className?: string;
}) {
  return (
    <Link
      href={href ?? `/show/${showId}/episodes`}
      onClick={(e) => e.stopPropagation()}
      className={`shrink-0 ${className}`}
    >
      <Badge variant="chip">{name}</Badge>
    </Link>
  );
}
