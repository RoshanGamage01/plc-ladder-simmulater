export function ToggleSwitch({ label, checked, onChange, disabled }) {
  return (
    <label className={`ds-toggle ${disabled ? "ds-toggle--disabled" : ""}`.trim()}>
      <input
        type="checkbox"
        className="ds-toggle__input"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange?.(e.target.checked)}
      />
      <span className="ds-toggle__track" aria-hidden />
      <span className="ds-toggle__label">{label}</span>
    </label>
  );
}
