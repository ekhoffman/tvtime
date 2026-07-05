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
      // inline-flex + min-w-0 - some real show titles are long enough to
      // overflow the viewport as a single unbroken pill even on their own
      // flex-wrap line, so this needs a hard cap + truncate rather than
      // relying on wrapping alone. A plain (inline-display) <a> doesn't give
      // its max-w-full child span a definite width to resolve against, so
      // this has to be a flex box itself first. Deliberately NOT shrink-0:
      // that disables the shrink flexbox needs to actually respect max-w-full
      // once this is alone on its wrapped line, and was letting long titles
      // render at full natural width, overflowing the card instead of
      // truncating.
      className={`inline-flex min-w-0 max-w-full ${className}`}
    >
      {/* truncate has to live on this inner block-level span, not on Badge
          itself - Badge is inline-flex, and text-overflow: ellipsis has no
          effect on a flex container's own text content (browsers hard-clip
          with no "…" instead), which is what was happening before. */}
      <Badge variant="chip" className="max-w-full">
        <span className="block min-w-0 truncate">{name}</span>
      </Badge>
    </Link>
  );
}
