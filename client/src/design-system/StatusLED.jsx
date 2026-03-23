export function StatusLED({ label, active, color = "output" }) {
  const c = color === "input" ? "ds-led--input" : "ds-led--output";
  return (
    <div className="ds-led-row">
      <span className={`ds-led ${c} ${active ? "ds-led--on" : ""}`.trim()} aria-hidden />
      <span className="ds-led-row__label">{label}</span>
    </div>
  );
}
