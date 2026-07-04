// The circular icon-or-initial button used for every icon-only nav/action
// control app-wide - back arrow, overflow menu, episode-sheet prev/next
// chevrons, the header avatar. Flat fill by default: some of these sit over a
// photo (Show Detail's full header) but others sit on the plain page
// background (the sticky collapsed header) - a translucent glass blend reads
// fine over a photo/dark background but washes out to nearly invisible over
// light theme's light page background, so it has to be a solid color that
// works in both spots.
export function CircleIconButton({
  children,
  size = 34,
  background = "var(--color-neutral-check)",
  shadow = true,
  className = "",
}: {
  children: React.ReactNode;
  size?: number;
  background?: string;
  shadow?: boolean;
  className?: string;
}) {
  return (
    <div
      className={`flex shrink-0 items-center justify-center rounded-full ${className}`}
      style={{
        width: size,
        height: size,
        background,
        boxShadow: shadow ? "0 3px 10px rgba(0,0,0,0.25)" : "none",
      }}
    >
      {children}
    </div>
  );
}
