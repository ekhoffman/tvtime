export function SettingsRow({
  label,
  value,
  chevron = false,
  destructive = false,
  isLast = false,
  onClick,
}: {
  label: string;
  value?: string;
  chevron?: boolean;
  destructive?: boolean;
  isLast?: boolean;
  onClick?: () => void;
}) {
  const Comp = onClick ? "button" : "div";
  return (
    <Comp
      type={onClick ? "button" : undefined}
      onClick={onClick}
      className="flex w-full items-center justify-between px-4 py-3.5"
      style={{
        borderBottom: isLast ? "none" : "1px solid var(--color-divider)",
      }}
    >
      <span
        className="text-sm font-bold"
        style={{ color: destructive ? "var(--color-destructive)" : "var(--color-text-primary)" }}
      >
        {label}
      </span>
      {value && (
        <span className="text-sm font-semibold" style={{ color: "var(--color-text-secondary)" }}>
          {value}
        </span>
      )}
      {chevron && (
        <svg width="8" height="14" viewBox="0 0 8 14" className="shrink-0">
          <path
            d="M1 1l6 6-6 6"
            stroke="var(--color-text-secondary)"
            strokeWidth="2"
            fill="none"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      )}
    </Comp>
  );
}
