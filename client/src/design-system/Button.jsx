export function Button({ children, variant = "primary", type = "button", className = "", disabled, ...rest }) {
  const v =
    variant === "ghost"
      ? "ds-btn ds-btn--ghost"
      : variant === "danger"
        ? "ds-btn ds-btn--danger"
        : "ds-btn ds-btn--primary";
  return (
    <button type={type} className={`${v} ${className}`.trim()} disabled={disabled} {...rest}>
      {children}
    </button>
  );
}
