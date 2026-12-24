import { useState } from 'react';
import { Link, useParams } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { KanbanSquare, List, Plus } from 'lucide-react';
import { projectsApi, tasksApi } from '../api/services';
import { useAuth } from '../auth/AuthContext';
import { extractErrorMessage } from '../api/axiosInstance';
import { PriorityBadge, TaskStatusBadge } from '../components/Badges';
import { ErrorAlert, LoadingState, Pagination } from '../components/UI';
import { formatDate } from '../utils/format';

const COLUMNS = [
  { key: 'TODO', label: 'To Do' },
  { key: 'IN_PROGRESS', label: 'In Progress' },
  { key: 'IN_REVIEW', label: 'In Review' },
  { key: 'COMPLETED', label: 'Completed' },
];

export function TaskBoardPage() {
  const { projectId: routeProjectId } = useParams({ strict: false });
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const canCreate = user?.role === 'ADMIN' || user?.role === 'PROJECT_MANAGER';

  const [view, setView] = useState('kanban');
  const [projectId, setProjectId] = useState(routeProjectId || '');
  const [priority, setPriority] = useState('');
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [page, setPage] = useState(0);
  const [actionError, setActionError] = useState('');

  const projectsQuery = useQuery({ queryKey: ['projects', 'my'], queryFn: projectsApi.my });

  const tasksQuery = useQuery({
    queryKey: ['tasks', 'board', projectId, priority, status, search, overdueOnly, page, view],
    queryFn: () =>
      tasksApi.list({
        projectId: projectId || undefined,
        priority: priority || undefined,
        status: view === 'table' && status ? status : undefined,
        search: search || undefined,
        overdueOnly: overdueOnly || undefined,
        page: view === 'kanban' ? 0 : page,
        size: view === 'kanban' ? 100 : 12,
        sortBy: 'dueDate',
        sortDir: 'asc',
      }),
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, target }) => tasksApi.updateStatus(id, target),
    onSuccess: () => {
      setActionError('');
      queryClient.invalidateQueries({ queryKey: ['tasks'] });
      queryClient.invalidateQueries({ queryKey: ['projects'] });
    },
    onError: (err) => setActionError(extractErrorMessage(err)),
  });

  const tasks = tasksQuery.data?.content || [];

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Task Board</h1>
          <p className="page-subtitle">Manage workflow progress: To Do → In Progress → In Review → Completed.</p>
        </div>
        <div className="header-actions">
          <div style={{ display: 'flex', border: '1px solid var(--color-border-strong)', borderRadius: 'var(--radius-sm)', overflow: 'hidden' }}>
            <button
              className={`btn btn-sm ${view === 'kanban' ? 'btn-primary' : 'btn-secondary'}`}
              style={{ borderRadius: 0, border: 'none' }}
              onClick={() => setView('kanban')}
            >
              <KanbanSquare size={14} /> Board
            </button>
            <button
              className={`btn btn-sm ${view === 'table' ? 'btn-primary' : 'btn-secondary'}`}
              style={{ borderRadius: 0, border: 'none' }}
              onClick={() => setView('table')}
            >
              <List size={14} /> Table
            </button>
          </div>
          {canCreate && (
            <Link to="/tasks/new" search={projectId ? { projectId } : undefined} className="btn btn-primary">
              <Plus size={15} /> Create Task
            </Link>
          )}
        </div>
      </div>

      <ErrorAlert message={actionError || tasksQuery.error?.message} />

      <div className="toolbar">
        <input
          className="input"
          placeholder="Search title or key..."
          value={search}
          onChange={(e) => { setSearch(e.target.value); setPage(0); }}
        />
        {!routeProjectId && (
          <select className="select" value={projectId} onChange={(e) => { setProjectId(e.target.value); setPage(0); }}>
            <option value="">All Accessible Projects</option>
            {(projectsQuery.data || []).map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
        )}
        <select className="select" value={priority} onChange={(e) => { setPriority(e.target.value); setPage(0); }}>
          <option value="">All Priorities</option>
          <option value="CRITICAL">Critical</option>
          <option value="HIGH">High</option>
          <option value="MEDIUM">Medium</option>
          <option value="LOW">Low</option>
        </select>
        {view === 'table' && (
          <select className="select" value={status} onChange={(e) => { setStatus(e.target.value); setPage(0); }}>
            <option value="">All Statuses</option>
            {COLUMNS.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
          </select>
        )}
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, cursor: 'pointer' }}>
          <input type="checkbox" checked={overdueOnly} onChange={(e) => { setOverdueOnly(e.target.checked); setPage(0); }} />
          Overdue only
        </label>
      </div>

      {tasksQuery.isLoading ? (
        <LoadingState label="Loading tasks..." />
      ) : view === 'kanban' ? (
        <div className="kanban-grid">
          {COLUMNS.map((col) => {
            const colTasks = tasks.filter((t) => t.status === col.key);
            return (
              <div key={col.key} className="kanban-column">
                <div className="kanban-column-header">
                  <span>{col.label}</span>
                  <span className="badge badge-neutral">{colTasks.length}</span>
                </div>
                {colTasks.map((t) => (
                  <div key={t.id} className={`kanban-card ${t.overdue ? 'overdue' : ''}`}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span className="kanban-key">{t.taskKey}</span>
                      <PriorityBadge priority={t.priority} />
                    </div>
                    <Link to="/tasks/$taskId" params={{ taskId: String(t.id) }} className="kanban-title">
                      {t.title}
                    </Link>
                    <div className="kanban-meta">
                      <span>{t.assigneeName}</span>
                      <span style={{ color: t.overdue ? 'var(--color-danger)' : 'inherit', fontWeight: t.overdue ? 600 : 400 }}>
                        {formatDate(t.dueDate)}
                      </span>
                    </div>
                    {t.status === 'TODO' && (
                      <button
                        className="btn btn-secondary btn-sm btn-block"
                        disabled={statusMutation.isPending}
                        onClick={() => statusMutation.mutate({ id: t.id, target: 'IN_PROGRESS' })}
                      >
                        Start Work
                      </button>
                    )}
                    {t.status === 'IN_PROGRESS' && (
                      <button
                        className="btn btn-primary btn-sm btn-block"
                        disabled={statusMutation.isPending}
                        onClick={() => statusMutation.mutate({ id: t.id, target: 'IN_REVIEW' })}
                      >
                        Submit for Review
                      </button>
                    )}
                    {t.status === 'IN_REVIEW' && (
                      <Link to="/tasks/$taskId" params={{ taskId: String(t.id) }} className="btn btn-secondary btn-sm btn-block">
                        {canCreate ? 'Review Submission' : 'Awaiting Approval'}
                      </Link>
                    )}
                  </div>
                ))}
                {!colTasks.length && (
                  <div style={{ fontSize: 12.5, color: 'var(--color-text-muted)', textAlign: 'center', padding: 20 }}>
                    No tasks
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="card">
          <div className="table-wrapper">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Task</th>
                  <th>Project</th>
                  <th>Assignee</th>
                  <th>Priority</th>
                  <th>Status</th>
                  <th>Due Date</th>
                </tr>
              </thead>
              <tbody>
                {tasks.map((t) => (
                  <tr key={t.id}>
                    <td>
                      <Link to="/tasks/$taskId" params={{ taskId: String(t.id) }} style={{ fontWeight: 600 }}>
                        {t.title}
                      </Link>
                      <div style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>
                        {t.taskKey} {t.overdue && <span className="badge badge-danger">Overdue</span>}
                      </div>
                    </td>
                    <td>{t.projectName}</td>
                    <td>{t.assigneeName}</td>
                    <td><PriorityBadge priority={t.priority} /></td>
                    <td><TaskStatusBadge status={t.status} /></td>
                    <td>{formatDate(t.dueDate)}</td>
                  </tr>
                ))}
                {!tasks.length && (
                  <tr><td colSpan={6} style={{ textAlign: 'center', padding: 32, color: 'var(--color-text-muted)' }}>No tasks match your filters.</td></tr>
                )}
              </tbody>
            </table>
          </div>
          <Pagination
            page={tasksQuery.data?.page || 0}
            totalPages={tasksQuery.data?.totalPages || 0}
            totalElements={tasksQuery.data?.totalElements || 0}
            size={tasksQuery.data?.size || 12}
            onPageChange={setPage}
          />
        </div>
      )}
    </div>
  );
}
