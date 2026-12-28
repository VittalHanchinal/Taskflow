import { useState } from 'react';
import { Link, useParams } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { KanbanSquare, List, Plus, X } from 'lucide-react';
import { projectsApi, tasksApi } from '../api/services';
import { useAuth } from '../auth/AuthContext';
import { extractErrorMessage } from '../api/axiosInstance';
import { PriorityBadge, TaskStatusBadge } from '../components/Badges';
import { ErrorAlert, LoadingState, Pagination } from '../components/UI';
import { formatDate } from '../utils/format';

const COLUMNS = [
  { key: 'TODO', label: 'To Do', dot: '#64748b' },
  { key: 'IN_PROGRESS', label: 'In Progress', dot: '#2563eb' },
  { key: 'IN_REVIEW', label: 'In Review', dot: '#d97706' },
  { key: 'COMPLETED', label: 'Completed', dot: '#059669' },
];

export function TaskBoardPage() {
  const { projectId: routeProjectId } = useParams({ strict: false });
  const { user, hasPermission, hasFeature } = useAuth();
  const queryClient = useQueryClient();

  const canCreate = hasPermission('TASK_CREATE');
  const canUpdateStatus = hasPermission('TASK_UPDATE_STATUS');
  const isAdmin = user?.role === 'ADMIN';
  const dragEnabled = hasFeature('KANBAN_DRAG_DROP');

  const isAssigneeOf = (t) => t.assigneeId != null && t.assigneeId === user?.id;
  const isReviewerOf = (t) => t.reviewerId != null && t.reviewerId === user?.id;
  const canReviewTask = (t) => !isAssigneeOf(t) && (isReviewerOf(t) || isAdmin);
  const canPickTask = (t) => t.assigneeId == null && t.status === 'TODO' && !isReviewerOf(t);

  const canMoveCard = (t) => {
    if (t.assigneeId == null) return false;
    if (t.status === 'COMPLETED') return canReviewTask(t);
    if (t.status === 'IN_REVIEW') return isAssigneeOf(t) || canReviewTask(t);
    return (isAssigneeOf(t) && canUpdateStatus) || isAdmin;
  };

  const [view, setView] = useState('kanban');
  const [projectId, setProjectId] = useState(routeProjectId || '');
  const [priority, setPriority] = useState('');
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [page, setPage] = useState(0);
  const [actionError, setActionError] = useState('');
  const [draggedTask, setDraggedTask] = useState(null);
  const [dragOverCol, setDragOverCol] = useState(null);

  // Reject reason modal when Reviewer drags IN_REVIEW -> IN_PROGRESS
  const [rejectModalTask, setRejectModalTask] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [rejectError, setRejectError] = useState('');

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

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['tasks'] });
    queryClient.invalidateQueries({ queryKey: ['projects'] });
    queryClient.invalidateQueries({ queryKey: ['dashboard'] });
  };

  const statusMutation = useMutation({
    mutationFn: ({ id, target }) => tasksApi.updateStatus(id, target),
    onSuccess: () => { setActionError(''); invalidateAll(); },
    onError: (err) => setActionError(extractErrorMessage(err)),
  });

  const claimMutation = useMutation({
    mutationFn: (id) => tasksApi.claim(id),
    onSuccess: () => { setActionError(''); invalidateAll(); },
    onError: (err) => setActionError(extractErrorMessage(err)),
  });

  const approveMutation = useMutation({
    mutationFn: (id) => tasksApi.approve(id),
    onSuccess: () => { setActionError(''); invalidateAll(); },
    onError: (err) => setActionError(extractErrorMessage(err)),
  });

  const rejectMutation = useMutation({
    mutationFn: ({ id, reason }) => tasksApi.reject(id, reason),
    onSuccess: () => {
      setRejectModalTask(null);
      setRejectReason('');
      setRejectError('');
      setActionError('');
      invalidateAll();
    },
    onError: (err) => setRejectError(extractErrorMessage(err)),
  });

  const handleDrop = (targetStatus) => {
    setDragOverCol(null);
    const task = draggedTask;
    setDraggedTask(null);
    if (!task || task.status === targetStatus) return;

    const from = task.status;

    if (task.assigneeId == null) {
      setActionError('Click "Pick Task" first to claim this unassigned task.');
      return;
    }

    if (from === 'IN_REVIEW' && targetStatus === 'COMPLETED') {
      if (isAssigneeOf(task)) {
        setActionError('You cannot approve your own task. Waiting for Reviewer: ' + task.reviewerName);
        return;
      }
      if (!canReviewTask(task)) {
        setActionError('Only the assigned Reviewer (' + task.reviewerName + ') or Admin can approve this task.');
        return;
      }
      approveMutation.mutate(task.id);
      return;
    }

    if (targetStatus === 'COMPLETED') {
      setActionError('Tasks must move through IN_REVIEW and be approved by the Reviewer before COMPLETED.');
      return;
    }

    if (from === 'IN_REVIEW' && targetStatus === 'IN_PROGRESS') {
      // Reviewer sending back requires a reason!
      if (canReviewTask(task)) {
        setRejectError('');
        setRejectReason('');
        setRejectModalTask(task);
        return;
      }
      // Assignee pulling back their own task
      if (isAssigneeOf(task)) {
        statusMutation.mutate({ id: task.id, target: 'IN_PROGRESS' });
        return;
      }
      setActionError('Only the Assignee or Reviewer (' + task.reviewerName + ') can move this task back.');
      return;
    }

    if (from === 'COMPLETED') {
      if (targetStatus !== 'IN_PROGRESS') {
        setActionError('Completed tasks can only be reopened back to IN_PROGRESS.');
        return;
      }
      if (!canReviewTask(task)) {
        setActionError('Only the assigned Reviewer (' + task.reviewerName + ') or Admin can reopen this task.');
        return;
      }
      statusMutation.mutate({ id: task.id, target: 'IN_PROGRESS' });
      return;
    }

    if (!isAssigneeOf(task) && !isAdmin) {
      setActionError('Only the person who picked/owns this task can move it.');
      return;
    }

    statusMutation.mutate({ id: task.id, target: targetStatus });
  };

  const tasks = tasksQuery.data?.content || [];

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Kanban Board</h1>
          <p className="page-subtitle">
            Pick unassigned tasks • Assignee submits to Review • Only the assigned Reviewer approves or sends back.
          </p>
        </div>
        <div className="header-actions">
          <div style={{ display: 'flex', border: '1px solid var(--color-border-strong)', borderRadius: 'var(--radius-sm)', overflow: 'hidden' }}>
            <button
              className={`btn btn-sm ${view === 'kanban' ? 'btn-primary' : 'btn-secondary'}`}
              style={{ borderRadius: 0, border: 'none' }}
              onClick={() => setView('kanban')}
            >
              <KanbanSquare size={14} /> Kanban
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
            <Link to="/tasks/new" className="btn btn-primary">
              <Plus size={15} /> Create Task
            </Link>
          )}
        </div>
      </div>

      <ErrorAlert message={actionError || tasksQuery.error?.message} />

      <div className="toolbar">
        <input
          className="input"
          placeholder="Search task key or title..."
          value={search}
          onChange={(e) => { setSearch(e.target.value); setPage(0); }}
        />
        <select
          className="select"
          value={projectId}
          onChange={(e) => { setProjectId(e.target.value); setPage(0); }}
        >
          <option value="">All Projects</option>
          {(projectsQuery.data || []).map((p) => (
            <option key={p.id} value={p.id}>{p.name}</option>
          ))}
        </select>
        <select
          className="select"
          value={priority}
          onChange={(e) => { setPriority(e.target.value); setPage(0); }}
        >
          <option value="">All Priorities</option>
          <option value="LOW">LOW</option>
          <option value="MEDIUM">MEDIUM</option>
          <option value="HIGH">HIGH</option>
          <option value="CRITICAL">CRITICAL</option>
        </select>
        {view === 'table' && (
          <select
            className="select"
            value={status}
            onChange={(e) => { setStatus(e.target.value); setPage(0); }}
          >
            <option value="">All Statuses</option>
            {COLUMNS.map((c) => (
              <option key={c.key} value={c.key}>{c.label}</option>
            ))}
          </select>
        )}
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={overdueOnly}
            onChange={(e) => { setOverdueOnly(e.target.checked); setPage(0); }}
          />
          Overdue Only
        </label>
      </div>

      {tasksQuery.isLoading ? (
        <LoadingState label="Loading tasks..." />
      ) : view === 'kanban' ? (
        <div className="kanban-grid">
          {COLUMNS.map((col) => {
            const colTasks = tasks.filter((t) => t.status === col.key);
            return (
              <div
                key={col.key}
                data-status={col.key}
                className={`kanban-column ${dragOverCol === col.key ? 'drag-over' : ''}`}
                onDragOver={(e) => {
                  e.preventDefault();
                  if (dragOverCol !== col.key) setDragOverCol(col.key);
                }}
                onDragLeave={() => setDragOverCol((cur) => (cur === col.key ? null : cur))}
                onDrop={(e) => {
                  e.preventDefault();
                  handleDrop(col.key);
                }}
              >
                <div className="kanban-column-header">
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                    <span className="legend-dot" style={{ background: col.dot }} />
                    {col.label}
                  </span>
                  <span className="badge badge-neutral">{colTasks.length}</span>
                </div>
                {colTasks.map((t) => {
                  const movable = canMoveCard(t);
                  const pickable = canPickTask(t);
                  const reviewerAction = canReviewTask(t);
                  const isMine = isAssigneeOf(t);

                  return (
                    <div
                      key={t.id}
                      draggable={dragEnabled && movable}
                      onDragStart={() => {
                        if (!dragEnabled || !movable) return;
                        setDraggedTask(t);
                        setActionError('');
                      }}
                      onDragEnd={() => { setDraggedTask(null); setDragOverCol(null); }}
                      className={`kanban-card ${t.overdue ? 'overdue' : ''}`}
                      style={{ cursor: dragEnabled && movable ? 'grab' : 'default' }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                        <span className="kanban-key">{t.taskKey}</span>
                        <PriorityBadge priority={t.priority} />
                      </div>

                      <Link to="/tasks/$taskId" params={{ taskId: String(t.id) }} className="kanban-title">
                        {t.title}
                      </Link>

                      <div style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>{t.projectName}</div>

                      <div style={{ fontSize: 11.5, display: 'flex', flexDirection: 'column', gap: 2, padding: '6px 8px', background: '#f8fafc', borderRadius: 8, border: '1px solid var(--color-border)' }}>
                        <div>
                          <span style={{ color: 'var(--color-text-muted)' }}>Assignee: </span>
                          <strong style={{ color: t.assigneeId == null ? '#c2410c' : 'var(--color-text)' }}>
                            {t.assigneeName}
                          </strong>
                        </div>
                        <div>
                          <span style={{ color: 'var(--color-text-muted)' }}>Reviewer: </span>
                          <strong>{t.reviewerName}</strong>
                        </div>
                      </div>

                      <div className="kanban-meta">
                        <span style={{ fontSize: 11.5 }}>{isMine ? 'Your Task' : t.assigneeId == null ? 'Open Pool' : 'View Only'}</span>
                        <span style={{ color: t.overdue ? 'var(--color-danger)' : 'inherit', fontWeight: t.overdue ? 600 : 400 }}>
                          {formatDate(t.dueDate)}
                        </span>
                      </div>

                      {pickable && (
                        <button
                          className="btn btn-primary btn-sm btn-block"
                          disabled={claimMutation.isPending}
                          onClick={() => claimMutation.mutate(t.id)}
                        >
                          Pick Task
                        </button>
                      )}

                      {t.status === 'TODO' && t.assigneeId != null && (isMine && canUpdateStatus || isAdmin) && (
                        <button
                          className="btn btn-secondary btn-sm btn-block"
                          disabled={statusMutation.isPending}
                          onClick={() => statusMutation.mutate({ id: t.id, target: 'IN_PROGRESS' })}
                        >
                          Start Work
                        </button>
                      )}

                      {t.status === 'IN_PROGRESS' && (isMine && canUpdateStatus || isAdmin) && (
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button
                            className="btn btn-secondary btn-sm"
                            style={{ flex: 1 }}
                            disabled={statusMutation.isPending}
                            onClick={() => statusMutation.mutate({ id: t.id, target: 'TODO' })}
                          >
                            ← To Do
                          </button>
                          <button
                            className="btn btn-primary btn-sm"
                            style={{ flex: 1.4 }}
                            disabled={statusMutation.isPending}
                            onClick={() => statusMutation.mutate({ id: t.id, target: 'IN_REVIEW' })}
                          >
                            Submit
                          </button>
                        </div>
                      )}

                      {t.status === 'IN_REVIEW' && (
                        reviewerAction ? (
                          <div style={{ display: 'flex', gap: 6 }}>
                            <button
                              className="btn btn-danger btn-sm"
                              style={{ flex: 1 }}
                              onClick={() => { setRejectError(''); setRejectReason(''); setRejectModalTask(t); }}
                            >
                              Reject
                            </button>
                            <button
                              className="btn btn-success btn-sm"
                              style={{ flex: 1 }}
                              disabled={approveMutation.isPending}
                              onClick={() => approveMutation.mutate(t.id)}
                            >
                              Approve
                            </button>
                          </div>
                        ) : isMine ? (
                          <button
                            className="btn btn-secondary btn-sm btn-block"
                            disabled={statusMutation.isPending}
                            onClick={() => statusMutation.mutate({ id: t.id, target: 'IN_PROGRESS' })}
                          >
                            Pull Back
                          </button>
                        ) : (
                          <Link to="/tasks/$taskId" params={{ taskId: String(t.id) }} className="btn btn-secondary btn-sm btn-block">
                            Waiting: {t.reviewerName}
                          </Link>
                        )
                      )}

                      {t.status === 'COMPLETED' && reviewerAction && (
                        <button
                          className="btn btn-secondary btn-sm btn-block"
                          disabled={statusMutation.isPending}
                          onClick={() => statusMutation.mutate({ id: t.id, target: 'IN_PROGRESS' })}
                        >
                          Reopen
                        </button>
                      )}
                    </div>
                  );
                })}
                {!colTasks.length && (
                  <div style={{ fontSize: 12.5, color: 'var(--color-text-muted)', textAlign: 'center', padding: '28px 12px' }}>
                    Drop a task here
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
                  <th>Reviewer</th>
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
                    <td style={{ color: t.assigneeId == null ? '#c2410c' : 'inherit', fontWeight: t.assigneeId == null ? 600 : 400 }}>
                      {t.assigneeName}
                    </td>
                    <td>{t.reviewerName}</td>
                    <td><PriorityBadge priority={t.priority} /></td>
                    <td><TaskStatusBadge status={t.status} /></td>
                    <td>{formatDate(t.dueDate)}</td>
                  </tr>
                ))}
                {!tasks.length && (
                  <tr><td colSpan={7} style={{ textAlign: 'center', padding: 32, color: 'var(--color-text-muted)' }}>No tasks match your filters.</td></tr>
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

      {rejectModalTask && (
        <div className="modal-backdrop" onClick={() => { setRejectError(''); setRejectModalTask(null); }}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="card-title">Send Back / Reject — {rejectModalTask.taskKey}</h3>
              <button className="btn btn-ghost btn-sm" onClick={() => { setRejectError(''); setRejectModalTask(null); }}><X size={16} /></button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setRejectError('');
                rejectMutation.mutate({ id: rejectModalTask.id, reason: rejectReason });
              }}
            >
              <div className="modal-body">
                <ErrorAlert message={rejectError} />
                <p style={{ color: 'var(--color-text-secondary)', marginBottom: 12 }}>
                  Moving <strong>{rejectModalTask.title}</strong> back to <strong>IN_PROGRESS</strong>. Please explain what needs to be fixed.
                </p>
                <textarea
                  className="textarea"
                  required
                  placeholder="Enter reason for sending back..."
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                />
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => { setRejectError(''); setRejectModalTask(null); }}>Cancel</button>
                <button type="submit" className="btn btn-danger" disabled={rejectMutation.isPending || !rejectReason.trim()}>
                  {rejectMutation.isPending ? 'Sending Back...' : 'Send Back'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
