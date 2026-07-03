// The "liquid glass" pill used for controls overlaid on photographic images
// (header back/overflow buttons, episode-sheet show badge) - same translucent
// white recipe regardless of app theme, since it always sits on top of a photo.
export function GlassPill({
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
        background: "rgba(255,255,255,0.22)",
        backdropFilter: "blur(6px)",
        WebkitBackdropFilter: "blur(6px)",
      }}
    >
      {children}
    </div>
  );
}
