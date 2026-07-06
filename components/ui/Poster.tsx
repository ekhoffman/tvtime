import { PosterPlaceholder } from "./PosterPlaceholder";

// Drop-in replacement for PosterPlaceholder once real image data exists:
// same className contract (sizing/rounding lives on the wrapper), falls back
// to the placeholder tile when there's no URL (e.g. a cast member TVMaze has
// no photo for) rather than a broken image. Plain <img> rather than
// next/image - no resize/optimization step needed (TVMaze's own "medium"
// size is already fetched at cache time, see lib/data/shows.ts).
export function Poster({
  src,
  alt,
  label,
  tileSize,
  className = "",
  priority = false,
}: {
  src?: string;
  alt: string;
  label?: string;
  tileSize?: number;
  className?: string;
  /** Skips lazy-load deferral for images known to be above the fold (e.g.
   *  the Show Detail header, or the first few Watch List cards). */
  priority?: boolean;
}) {
  if (!src) return <PosterPlaceholder label={label} tileSize={tileSize} className={className} />;

  return (
    <div className={`relative shrink-0 overflow-hidden ${className}`}>
      <img
        src={src}
        alt={alt}
        loading={priority ? "eager" : "lazy"}
        fetchPriority={priority ? "high" : "auto"}
        className="absolute inset-0 h-full w-full object-cover"
      />
    </div>
  );
}
