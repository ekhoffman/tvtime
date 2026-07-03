export function DotsCarousel({ count, activeIndex }: { count: number; activeIndex: number }) {
  return (
    <div className="flex justify-center gap-1.5 pb-2.5">
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="rounded-full"
          style={{
            width: i === activeIndex ? 6 : 5,
            height: i === activeIndex ? 6 : 5,
            background: "var(--color-accent)",
            opacity: i === activeIndex ? 1 : 0.3,
          }}
        />
      ))}
    </div>
  );
}
