export function Panel({ title, subtitle, children, className = "", headerRight }) {
  return (
    <section className={`ds-panel ${className}`.trim()}>
      {(title || subtitle || headerRight) && (
        <header className="ds-panel__header">
          <div>
            {title && <h2 className="ds-panel__title">{title}</h2>}
            {subtitle && <p className="ds-panel__subtitle">{subtitle}</p>}
          </div>
          {headerRight}
        </header>
      )}
      <div className="ds-panel__body">{children}</div>
    </section>
  );
}
