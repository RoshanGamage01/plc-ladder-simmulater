export function TextArea({ label, hint, className = "", id, ...rest }) {
  const tid = id || rest.name || "textarea";
  return (
    <div className={`ds-field ${className}`.trim()}>
      {label && (
        <label className="ds-field__label" htmlFor={tid}>
          {label}
        </label>
      )}
      <textarea id={tid} className="ds-textarea" spellCheck={false} {...rest} />
      {hint && <p className="ds-field__hint">{hint}</p>}
    </div>
  );
}
