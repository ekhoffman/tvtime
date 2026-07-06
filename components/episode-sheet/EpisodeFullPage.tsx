import { EpisodeSheetContent } from "./EpisodeSheetContent";
import type { EpisodeDetail } from "@/lib/data/types";

export function EpisodeFullPage({ episode }: { episode: EpisodeDetail }) {
  return (
    <div className="flex h-full flex-col pt-3" style={{ background: "var(--color-card)" }}>
      {/* pt-3: the modal presentation has its own drag-handle row above the
          dots carousel (see BottomSheet), which gives it breathing room from
          the viewport edge for free - this full-page presentation has no
          such element, so without this the dots sit flush against the top
          of the screen and get visually clipped by it.

          backHref renders the "back to Watch List" button inside
          EpisodeSheetContent's own poster container, so it's always
          anchored to the photo itself rather than to this outer page (which
          also has the dots carousel above the poster - anchoring to the
          page put the button in the dots' row, not the photo). */}
      <EpisodeSheetContent episode={episode} backHref="/" />
    </div>
  );
}
