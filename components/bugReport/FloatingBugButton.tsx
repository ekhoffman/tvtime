// Floating entry point for the bug report sheet (tv-tracker-prd-addendum-bug-reporting.md
// §3.1). Accent-filled (not the CircleIconButton neutral-gray chrome color)
// so it stays visible against the card list per the design handoff -
// intentionally its own small component rather than a CircleIconButton
// variant, since CircleIconButton's whole point is a single consistent
// neutral-gray "chrome" treatment this button deliberately breaks from.
export function FloatingBugButton({ onClick }: { onClick: () => void }) {
  // "preview" sits higher (4rem) to clear Cloudflare Pages' own preview
  // banner/compiler-error affordances in that environment; production sits
  // at the standard 1rem corner offset.
  const bottom = import.meta.env.VITE_APP_ENV === "preview" ? "4rem" : "1rem";

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Report a bug"
      className="fixed left-4 z-40 flex h-12 w-12 items-center justify-center rounded-full opacity-90 shadow-lg transition-opacity hover:opacity-100"
      style={{ bottom, background: "var(--color-accent)", boxShadow: "0 4px 16px rgba(0,0,0,0.28)" }}
    >
      <BugIcon />
    </button>
  );
}

function BugIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
      <rect x="6" y="6" width="8" height="10" rx="4" stroke="#fff" strokeWidth="1.6" />
      <line x1="10" y1="4" x2="10" y2="6" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" />
      <line x1="3.5" y1="8.5" x2="6" y2="9.5" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" />
      <line x1="3.5" y1="15" x2="6" y2="13.5" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" />
      <line x1="16.5" y1="8.5" x2="14" y2="9.5" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" />
      <line x1="16.5" y1="15" x2="14" y2="13.5" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" />
      <line x1="7.5" y1="4.5" x2="8.8" y2="6" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" />
      <line x1="12.5" y1="4.5" x2="11.2" y2="6" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}
