import { formatEnumLabel } from '../utils/format';
import { guessTeamRoleFromJobTitle, ROLE_META } from '../utils/teamRoles';

export function TaskStatusBadge({ status }) {
  const map = {
    TODO: { cls: 'badge-neutral', label: 'To Do' },
    IN_PROGRESS: { cls: 'badge-info', label: 'In Progress' },
    IN_REVIEW: { cls: 'badge-warning', label: 'Code Review' },
    QA_TESTING: { cls: 'badge-primary', label: 'QA Testing' },
    COMPLETED: { cls: 'badge-success', label: 'Completed' },
  };
  const meta = map[status];
  return <span className={`badge ${meta?.cls || 'badge-neutral'}`}>{meta?.label || formatEnumLabel(status)}</span>;
}

export function PriorityBadge({ priority }) {
  const map = {
    LOW: 'badge-neutral',
    MEDIUM: 'badge-info',
    HIGH: 'badge-warning',
    CRITICAL: 'badge-danger',
  };
  return <span className={`badge ${map[priority] || 'badge-neutral'}`}>{priority}</span>;
}

export function ProjectStatusBadge({ status, teamCount }) {
  if (status === 'PLANNED') {
    if (teamCount === 0) {
      return <span className="badge badge-neutral">Not Assigned</span>;
    }
    return <span className="badge badge-info">Not Started</span>;
  }
  const map = {
    ACTIVE: { cls: 'badge-primary', label: 'Active' },
    ON_HOLD: { cls: 'badge-warning', label: 'On Hold' },
    COMPLETED: { cls: 'badge-success', label: 'Completed' },
    CANCELLED: { cls: 'badge-danger', label: 'Cancelled' },
  };
  const meta = map[status];
  return <span className={`badge ${meta?.cls || 'badge-neutral'}`}>{meta?.label || formatEnumLabel(status)}</span>;
}

export function RoleBadge({ role, jobTitle }) {
  if (role === 'ADMIN') {
    return <span className="badge badge-primary">Admin</span>;
  }
  const effectiveKey = ROLE_META[role] ? role : (jobTitle ? guessTeamRoleFromJobTitle(jobTitle) : null);
  if (effectiveKey && ROLE_META[effectiveKey]) {
    const meta = ROLE_META[effectiveKey];
    return (
      <span
        className="badge"
        style={{ background: meta.bg, color: meta.color }}
      >
        {meta.label}
      </span>
    );
  }
  const map = {
    PROJECT_MANAGER: 'badge-info',
    EMPLOYEE: 'badge-neutral',
  };
  return <span className={`badge ${map[role] || 'badge-neutral'}`}>{formatEnumLabel(role)}</span>;
}
