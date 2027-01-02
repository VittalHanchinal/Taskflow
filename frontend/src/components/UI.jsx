import { Link } from '@tanstack/react-router';
import { AlertCircle, ChevronLeft, ChevronRight, Inbox } from 'lucide-react';

export function LoadingState({ label = 'Loading...' }) {
  return (
    <div className="loading-center">
      <div className="spinner" />
      <span>{label}</span>
    </div>
  );
}

export function ErrorAlert({ message }) {
  if (!message) return null;
  return (
    <div className="alert alert-error" role="alert">
      <AlertCircle size={17} style={{ flexShrink: 0, marginTop: 1 }} />
      <span>{message}</span>
    </div>
  );
}

export function SuccessAlert({ message }) {
  if (!message) return null;
  return (
    <div className="alert alert-success" role="status">
      <span>{message}</span>
    </div>
  );
}

export function EmptyState({ title, description, action }) {
  return (
    <div className="empty-state">
      <div className="empty-state-icon">
        <Inbox size={22} />
      </div>
      <h3>{title}</h3>
      {description && <p style={{ marginBottom: action ? 16 : 0 }}>{description}</p>}
      {action}
    </div>
  );
}

export function StatCard({
  label,
  value,
  hint,
  pill,
  pillBg = '#fff7ed',
  pillColor = '#ea580c',
  icon: Icon,
  iconBg = 'linear-gradient(135deg, #dc2626, #ea580c)',
  iconColor = '#ffffff',
  to,
  search,
}) {
  const card = (
    <div className="stat-card" style={to ? { cursor: 'pointer' } : undefined}>
      {Icon && (
        <div className="stat-icon" style={{ background: iconBg, color: iconColor }}>
          <Icon size={17} />
        </div>
      )}
      <div className="stat-body">
        <div className="stat-body-top">
          <div className="stat-label">{label}</div>
          {pill !== undefined && pill !== null && (
            <span className="stat-pill" style={{ background: pillBg, color: pillColor }}>
              {pill}
            </span>
          )}
        </div>
        <div className="stat-value">{value ?? 0}</div>
        {hint && <div className="stat-hint">{hint}</div>}
      </div>
    </div>
  );

  if (to) {
    return (
      <Link to={to} search={search} style={{ textDecoration: 'none', color: 'inherit', display: 'block', height: '100%' }}>
        {card}
      </Link>
    );
  }
  return card;
}

export function ProgressBar({ value = 0 }) {
  const numeric = Math.min(100, Math.max(0, Number(value) || 0));
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
      <div className="progress-track" style={{ flex: 1 }}>
        <div
          className={`progress-fill ${numeric >= 100 ? 'success' : ''}`}
          style={{ width: `${numeric}%` }}
        />
      </div>
      <span style={{ fontSize: 12.5, fontWeight: 600, minWidth: 42, textAlign: 'right' }}>
        {numeric.toFixed(0)}%
      </span>
    </div>
  );
}

export function Pagination({ page, totalPages, totalElements, size, onPageChange }) {
  if (!totalElements || totalPages <= 1) return null;
  const start = page * size + 1;
  const end = Math.min(totalElements, (page + 1) * size);
  return (
    <div className="pagination">
      <span>
        Showing <strong>{start}–{end}</strong> of <strong>{totalElements}</strong>
      </span>
      <div style={{ display: 'flex', gap: 8 }}>
        <button
          className="btn btn-secondary btn-sm"
          disabled={page <= 0}
          onClick={() => onPageChange(page - 1)}
        >
          <ChevronLeft size={14} /> Previous
        </button>
        <span style={{ display: 'inline-flex', alignItems: 'center', padding: '0 6px' }}>
          Page {page + 1} of {totalPages}
        </span>
        <button
          className="btn btn-secondary btn-sm"
          disabled={page + 1 >= totalPages}
          onClick={() => onPageChange(page + 1)}
        >
          Next <ChevronRight size={14} />
        </button>
      </div>
    </div>
  );
}
