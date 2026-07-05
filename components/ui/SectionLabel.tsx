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
