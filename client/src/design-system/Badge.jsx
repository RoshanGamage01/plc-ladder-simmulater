export function Badge({ children, tone = "neutral" }) {
  const t =
    tone === "success"
      ? "ds-badge--success"
      : tone === "warn"
        ? "ds-badge--warn"
        : tone === "accent"
          ? "ds-badge--accent"
          : "ds-badge--neutral";
  return <span className={`ds-badge ${t}`.trim()}>{children}</span>;
}
