const number = new Intl.NumberFormat();

export function MetricCards({ items, totals, selected, onChange, label, className = '' }) {
  return (
    <div className={`metric-cards ${className}`} role="group" aria-label={label}>
      {items.map(({ key, label: title, description }) => {
        const value = key === 'all' ? '' : key;
        return (
          <button key={key} type="button" className="metric-card selection-tone" data-tone={key}
            aria-pressed={selected === value} onClick={() => onChange(value)}>
            <span className="metric-card-value">
              <span>{title}</span>
              <strong>{totals ? number.format(totals[key]) : '—'}</strong>
            </span>
            {description && <span className="metric-card-note">{description}</span>}
          </button>
        );
      })}
    </div>
  );
}
