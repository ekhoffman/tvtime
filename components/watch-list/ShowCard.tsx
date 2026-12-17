import { Link, useLocation } from "react-router-dom";
import { Badge } from "@/components/ui/Badge";
import { Checkmark } from "@/components/ui/Checkmark";
import { Poster } from "@/components/ui/Poster";
import { ShowBadge } from "@/components/ui/ShowBadge";
import { episodeCode } from "@/lib/format";
import type { WatchListCard } from "@/lib/data/types";

export function ShowCard({
  card,
  onToggleWatched,
  priority = false,
}: {
  card: WatchListCard;
  onToggleWatched: () => void;
  /** For the first few cards actually visible in the initial viewport. */
  priority?: boolean;
}) {
  const { show, episode, watched, watchCount, upcomingEpisodes, badge } = card;
  const location = useLocation();

  return (
    <div
      // transition-opacity: eases the watched/unwatched dimming in instead
      // of snapping instantly - safe alongside animate-card-in's entrance
      // animation since that only ever animates transform (see its own
      // comment for why opacity is deliberately kept out of it).
      className="animate-card-in relative mb-2 flex items-center gap-3 rounded-card p-2.5 transition-opacity duration-300"
      style={{ background: "var(--color-card)", opacity: watched ? "var(--watched-opacity)" : 1 }}
    >
      {/* "Stretched link" tap target for the whole card, sitting behind (z-0)
          the show badge and checkmark below (both z-10) - those stay
          independently clickable/focusable on top of it rather than nested
          inside it, avoiding an invalid link-in-link ARIA tree (the previous
          role="link" div wrapping ShowBadge's real <a> had this problem even
          though it wasn't a literal <a>-in-<a>). The poster/text column has
          pointer-events disabled so clicks there fall through to this link;
          ShowBadge re-enables its own so it isn't swallowed by that. */}
      <Link
        to={`/episode/${episode.id}`}
        state={{ backgroundLocation: location }}
        aria-label={`${show.name}: ${episode.name}`}
        className="absolute inset-0 z-0 rounded-card"
      />
      <div className="relative z-10 flex flex-1 items-center gap-3 min-w-0 pointer-events-none">
        <Poster src={show.posterUrl} alt={show.name} label="POSTER" className="h-20 w-14 rounded-thumb" priority={priority} />
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="pointer-events-auto">
              <ShowBadge showId={show.id} name={show.name} />
            </span>
            {badge === "SERIES_FINALE" ? (
              // Same word as a season finale on purpose (no room on the card
              // for "SERIES FINALE") - the gold treatment is the difference.
              <Badge variant="gold">FINALE</Badge>
            ) : (
              badge && <Badge variant="accent">{badge}</Badge>
            )}
          </div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs" style={{ color: "var(--color-text-secondary)" }}>
              {episodeCode(episode.seasonNumber, episode.episodeNumber)}
            </span>
            {upcomingEpisodes.length > 0 && <Badge variant="accent-soft">+{upcomingEpisodes.length}</Badge>}
          </div>
          <span className="min-w-0 truncate text-[15px] font-extrabold" style={{ color: "var(--color-text-primary)" }}>
            {episode.name}
          </span>
        </div>
      </div>
      <div className="relative z-10 shrink-0">
        <Checkmark filled={watched} size={30} onClick={onToggleWatched} label={`Mark "${episode.name}" watched`} />
        {watched && watchCount > 1 && (
          <span
            className="absolute -right-2.5 -top-2 rounded-full px-1.5 py-0.5 text-[9px] font-extrabold"
            style={{
              background: "var(--color-bg)",
              color: "var(--color-accent)",
              border: "1.5px solid var(--color-accent)",
            }}
          >
            &times;{watchCount}
          </span>
        )}
      </div>
    </div>
  );
}
