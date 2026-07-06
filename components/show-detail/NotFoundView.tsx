import { Link } from "react-router-dom";

// Replaces Next's notFound() (which threw a special error caught by a
// not-found.tsx boundary) - just a plain rendered state here, since a
// client SPA has no equivalent server-side throw-and-catch mechanism.
export function NotFoundView({ label }: { label: string }) {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-2 px-8 text-center">
      <p className="text-[15px] font-bold" style={{ color: "var(--color-text-primary)" }}>
        {label} not found
      </p>
      <Link to="/" className="mt-2 text-sm font-bold" style={{ color: "var(--color-accent)" }}>
        Back to Watch List
      </Link>
    </div>
  );
}
