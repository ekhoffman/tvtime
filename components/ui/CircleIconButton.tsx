// The circular icon button used for every icon-only nav/action control app-
// wide - back arrow, overflow menu, episode-sheet prev/next chevrons. Flat,
// theme-independent fill: some of these sit over a photo (Show Detail's full
// header) but others sit on the plain page background (the sticky collapsed
// header) - a translucent glass blend reads fine over a photo/dark background
// but washes out to nearly invisible over light theme's light page background,
// so it has to be a solid color that works in both spots.
export function CircleIconButton({
  children,
  size = 34,
  className = "",
}: {
  children: React.ReactNode;
  size?: number;
  className?: string;
}) {
  return (
    <div
      className={`flex shrink-0 items-center justify-center rounded-full ${className}`}
      style={{
        width: size,
        height: size,
        background: "var(--color-neutral-check)",
        boxShadow: "0 3px 10px rgba(0,0,0,0.25)",
      }}
    >
      {children}
    </div>
  );
}
