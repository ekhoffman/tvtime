import Image from "next/image";
import { PosterPlaceholder } from "./PosterPlaceholder";

// Drop-in replacement for PosterPlaceholder once real image data exists:
// same className contract (sizing/rounding lives on the wrapper), falls back
// to the placeholder tile when there's no URL (e.g. a cast member TVMaze has
// no photo for) rather than a broken image.
export function Poster({
  src,
  alt,
  label,
  tileSize,
  className = "",
  sizes = "200px",
  priority = false,
}: {
  src?: string;
  alt: string;
  label?: string;
  tileSize?: number;
  className?: string;
  sizes?: string;
  /** Skips lazy-load deferral for images known to be above the fold (e.g.
   *  the Show Detail header, or the first few Watch List cards). */
  priority?: boolean;
}) {
  if (!src) return <PosterPlaceholder label={label} tileSize={tileSize} className={className} />;

  return (
    <div className={`relative shrink-0 overflow-hidden ${className}`}>
      <Image src={src} alt={alt} fill sizes={sizes} priority={priority} className="object-cover" />
    </div>
  );
}
