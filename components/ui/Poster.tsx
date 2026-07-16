import { useState } from "react";
import { PosterPlaceholder } from "./PosterPlaceholder";

// Drop-in replacement for PosterPlaceholder once real image data exists:
// same className contract (sizing/rounding lives on the wrapper), falls back
// to the placeholder tile when there's no URL (e.g. a cast member TVMaze has
// no photo for) rather than a broken image. Plain <img> rather than
// next/image - no resize/optimization step needed (TVMaze's own "medium"
// size is already fetched at cache time, see lib/data/shows.ts).
export function Poster({
  src,
  fallbackSrc,
  alt,
  label,
  tileSize,
  className = "",
  priority = false,
  showLoadingState = false,
}: {
  src?: string;
  /** Swapped in if `src` fails to load (e.g. the Episode Sheet passing a
   *  derived full-resolution URL - see lib/tvmaze/image.ts - falls back to
   *  the known-good cached URL it was derived from if TVMaze doesn't
   *  actually have that size for this particular image). */
  fallbackSrc?: string;
  alt: string;
  label?: string;
  tileSize?: number;
  className?: string;
  /** Skips lazy-load deferral for images known to be above the fold (e.g.
   *  the Show Detail header, or the first few Watch List cards). */
  priority?: boolean;
  /** Covers the image with the placeholder tile until it finishes decoding,
   *  instead of leaving whatever the <img> was previously showing on
   *  screen. Off by default - list/grid posters essentially never change
   *  `src` after mount, so there's nothing for this to protect against
   *  there. The Episode Sheet turns it on because swiping between episodes
   *  reuses this component with a fast-changing `src`, and the browser
   *  otherwise keeps rendering the outgoing episode's photo until the
   *  incoming one finishes downloading. */
  showLoadingState?: boolean;
}) {
  const [loaded, setLoaded] = useState(false);
  // Tracks which `src` value has already failed, so a fallback only kicks in
  // after a real error and clears itself the moment `src` moves on to a
  // different image (e.g. swiping to another episode) rather than sticking
  // forever.
  const [failedSrc, setFailedSrc] = useState<string | undefined>(undefined);

  if (!src) return <PosterPlaceholder label={label} tileSize={tileSize} className={className} />;

  const resolvedSrc = src === failedSrc && fallbackSrc ? fallbackSrc : src;

  return (
    <div className={`relative shrink-0 overflow-hidden ${className}`}>
      {showLoadingState && !loaded && <PosterPlaceholder label={label} tileSize={tileSize} className="absolute inset-0" />}
      <img
        // Keyed by src so React mounts a fresh <img> per image rather than
        // mutating one element's src in place - without this the browser
        // keeps the previously-decoded bitmap on screen (frozen, not
        // cleared) for as long as the new image takes to download, which
        // reads as "wrong photo" once showLoadingState callers have already
        // swapped surrounding text (name/airdate/etc) to the new episode.
        key={resolvedSrc}
        src={resolvedSrc}
        alt={alt}
        loading={priority ? "eager" : "lazy"}
        fetchPriority={priority ? "high" : "auto"}
        onLoad={() => setLoaded(true)}
        onError={() => {
          if (fallbackSrc && resolvedSrc !== fallbackSrc) setFailedSrc(src);
        }}
        className={`absolute inset-0 h-full w-full object-cover ${showLoadingState && !loaded ? "opacity-0" : "opacity-100"}`}
      />
    </div>
  );
}
