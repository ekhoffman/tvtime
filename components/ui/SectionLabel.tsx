import { Badge } from "./Badge";

// "Watch Later" / "Not Started" style plain label vs. the "Watch Next" pill
// label. Only ever a bottom margin/padding, matching ShowCard's own `mb-2` -
// the gap above a label comes entirely from the previous section's last
// card already having that same mb-2, so adding more space on the label's
// own top would double it up; this keeps every gap in the list, header or
// not, the same size.
export function SectionLabel({
  children,
  variant = "plain",
}: {
  children: React.ReactNode;
  variant?: "plain" | "pill";
}) {
  if (variant === "pill") {
    return (
      <div className="mb-2 flex justify-center">
        <Badge variant="accent-soft" uppercase>
          {children}
        </Badge>
      </div>
    );
  }
  return (
    <div
      className="px-1 pb-2 text-center text-xs font-extrabold uppercase tracking-wide"
      style={{ color: "var(--color-text-secondary)" }}
    >
      {children}
    </div>
  );
}

// Placeholder for the "Watch Next" pill label, shown while the live trio is
// loading so the skeleton block's height already accounts for the label -
// otherwise it pops in on top of the skeleton cards once real content
// arrives, shifting everything below it down. Unlike CardSkeleton's bars
// (which use --color-bg against a contrasting --color-card card surface),
// this pill sits directly on the page background, so it needs its own
// contrasting fill - --color-bg here would be invisible against itself.
export function SectionLabelSkeleton() {
  return (
    <div className="mb-2 flex justify-center">
      <div
        data-testid="section-label-skeleton"
        className="h-6 w-28 animate-pulse rounded-full"
        style={{ background: "var(--color-chip-bg)" }}
      />
    </div>
  );
}
