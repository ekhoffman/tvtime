export function SettingsGroup({
  label,
  children,
  disabled = false,
}: {
  label: string;
  children: React.ReactNode;
  disabled?: boolean;
}) {
  return (
    <div className="mt-5.5 first:mt-0">
      <div
        className="mb-2 text-xs font-extrabold uppercase tracking-wide"
        style={{ color: "var(--color-text-secondary)" }}
      >
        {label}
      </div>
      <div
        className="overflow-hidden rounded-setting"
        style={{ background: "var(--color-card)", opacity: disabled ? 0.55 : 1 }}
      >
        {children}
      </div>
    </div>
  );
}
