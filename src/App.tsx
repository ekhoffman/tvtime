// Step 1 scaffold placeholder - proves the Vite + Tailwind + font toolchain
// works end to end. Replaced with the real route tree/providers in Step 4 of
// the Next.js -> Vite migration (see the plan for the full sequencing).
export function App() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-2" style={{ background: "var(--color-bg)" }}>
      <h1 className="text-3xl font-black" style={{ color: "var(--color-text-primary)" }}>
        TV Time(travel)
      </h1>
      <p className="font-mono text-sm" style={{ color: "var(--color-text-secondary)" }}>
        Vite scaffold OK
      </p>
    </div>
  );
}
