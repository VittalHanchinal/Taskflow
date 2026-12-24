import { formatEnumLabel } from '../utils/format';

export function TaskStatusBadge({ status }) {
  const map = {
    TODO: 'badge-neutral',
    IN_PROGRESS: 'badge-info',
    IN_REVIEW: 'badge-warning',
    COMPLETED: 'badge-success',
  };
  return <span className={`badge ${map[status] || 'badge-neutral'}`}>{formatEnumLabel(status)}</span>;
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

export function ProjectStatusBadge({ status }) {
  const map = {
    PLANNED: 'badge-neutral',
    ACTIVE: 'badge-primary',
    ON_HOLD: 'badge-warning',
    COMPLETED: 'badge-success',
    CANCELLED: 'badge-danger',
  };
  return <span className={`badge ${map[status] || 'badge-neutral'}`}>{formatEnumLabel(status)}</span>;
}

export function RoleBadge({ role }) {
  const map = {
    ADMIN: 'badge-primary',
    PROJECT_MANAGER: 'badge-info',
    EMPLOYEE: 'badge-neutral',
  };
  return <span className={`badge ${map[role] || 'badge-neutral'}`}>{formatEnumLabel(role)}</span>;
}
