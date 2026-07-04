import { Badge } from "./Badge";

// "Watch Later" / "Not Started" style plain label vs. the "Watch Next" pill label.
export function SectionLabel({
  children,
  variant = "plain",
}: {
  children: React.ReactNode;
  variant?: "plain" | "pill";
}) {
  if (variant === "pill") {
    return (
      <div className="my-1.5 flex justify-center">
        <Badge variant="accent-soft" uppercase>
          {children}
        </Badge>
      </div>
    );
  }
  return (
    <div
      className="px-1 py-2 text-center text-xs font-extrabold uppercase tracking-wide"
      style={{ color: "var(--color-text-secondary)" }}
    >
      {children}
    </div>
  );
}
