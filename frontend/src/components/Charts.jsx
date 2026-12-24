export function StatusDonutChart({ segments = [], centerLabel = 'Tasks' }) {
  const total = segments.reduce((sum, s) => sum + (Number(s.value) || 0), 0);
  const size = 168;
  const stroke = 20;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;

  let cumulativeOffset = 0;

  return (
    <div className="chart-layout">
      <div className="donut-wrap">
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ transform: 'rotate(-90deg)' }}>
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="#f1f5f9"
            strokeWidth={stroke}
          />
          {total > 0 &&
            segments.map((seg) => {
              const val = Number(seg.value) || 0;
              if (val <= 0) return null;
              const dashLength = (val / total) * circumference;
              const dashOffset = -cumulativeOffset;
              cumulativeOffset += dashLength;
              return (
                <circle
                  key={seg.label}
                  cx={size / 2}
                  cy={size / 2}
                  r={radius}
                  fill="none"
                  stroke={seg.color}
                  strokeWidth={stroke}
                  strokeDasharray={`${dashLength} ${circumference}`}
                  strokeDashoffset={dashOffset}
                  strokeLinecap="butt"
                />
              );
            })}
        </svg>
        <div className="donut-center">
          <div className="donut-total">{total}</div>
          <div className="donut-caption">{centerLabel}</div>
        </div>
      </div>

      <div className="legend-list">
        {segments.map((seg) => {
          const val = Number(seg.value) || 0;
          const pct = total > 0 ? Math.round((val / total) * 100) : 0;
          return (
            <div key={seg.label} className="legend-row">
              <span className="legend-label">
                <span className="legend-dot" style={{ background: seg.color }} />
                {seg.label}
              </span>
              <span className="legend-value">
                {val} <span style={{ color: 'var(--color-text-muted)', fontWeight: 500 }}>({pct}%)</span>
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function HorizontalBarList({ items = [] }) {
  const maxTotal = Math.max(
    1,
    items.reduce((sum, item) => sum + (Number(item.value) || 0), 0)
  );

  return (
    <div className="bar-list">
      {items.map((item) => {
        const val = Number(item.value) || 0;
        const base = item.total != null ? Math.max(1, Number(item.total)) : maxTotal;
        const pct = Math.min(100, Math.round((val / base) * 100));
        return (
          <div key={item.label}>
            <div className="bar-row-head">
              <span style={{ fontWeight: 500, color: 'var(--color-text-secondary)' }}>{item.label}</span>
              <span style={{ fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>
                {val} <span style={{ color: 'var(--color-text-muted)', fontWeight: 500 }}>({pct}%)</span>
              </span>
            </div>
            <div className="bar-track">
              <div className="bar-fill" style={{ width: `${pct}%`, background: item.color }} />
            </div>
          </div>
        );
      })}
    </div>
  );
}
