"use client";

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div
      className="flex gap-1.5 rounded-full p-1"
      style={{ background: "var(--color-card)" }}
      role="tablist"
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(opt.value)}
            className={`flex-1 rounded-full px-3 py-2 text-[13px] ${
              active ? "font-extrabold" : "font-bold"
            }`}
            style={{
              background: active ? "var(--color-accent)" : "transparent",
              color: active ? "#fff" : "var(--color-text-secondary)",
            }}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
