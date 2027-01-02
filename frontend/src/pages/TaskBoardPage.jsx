import { Select } from '../components/CustomSelect';
import { useEffect, useState } from 'react';
import { Link, useParams, useSearch } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Calendar, Eye, KanbanSquare, List, Plus, Search, X } from 'lucide-react';
import { projectsApi, tasksApi } from '../api/services';
import { useAuth } from '../auth/AuthContext';
import { extractErrorMessage } from '../api/axiosInstance';
import { PriorityBadge, TaskStatusBadge } from '../components/Badges';
import { ErrorAlert, LoadingState, Pagination } from '../components/UI';
import { formatDate, getInitials } from '../utils/format';

const COLUMNS = [
  { key: 'TODO', label: 'To Do', dot: '#64748b' },
  { key: 'IN_PROGRESS', label: 'In Progress', dot: '#ea580c' },
  { key: 'IN_REVIEW', label: 'Code Review', dot: '#f59e0b' },
  { key: 'QA_TESTING', label: 'QA Testing', dot: '#2563eb' },
  { key: 'COMPLETED', label: 'Completed', dot: '#059669' },
];

export function TaskBoardPage() {
  const { projectId: routeProjectId } = useParams({ strict: false });
  const urlSearch = useSearch({ strict: false });
  const { user, hasPermission } = useAuth();
  const queryClient = useQueryClient();

  const canCreate = hasPermission('TASK_CREATE');
  const canUpdateStatus = hasPermission('TASK_UPDATE_STATUS');
  const canApprovePerm = hasPermission('TASK_APPROVE');
  const canRejectPerm = hasPermission('TASK_REJECT');
  const isAdmin = user?.role === 'ADMIN';
  const dragEnabled = true;

  const isAssigneeOf = (t) => t.assigneeId != null && t.assigneeId === user?.id;
  const isReviewerOf = (t) => t.reviewerId != null && t.reviewerId === user?.id;
  const canApproveTask = (t) => !isAssigneeOf(t) && (isReviewerOf(t) || canApprovePerm || isAdmin);
  const canRejectTask = (t) => !isAssigneeOf(t) && (isReviewerOf(t) || canRejectPerm || isAdmin);
  const canReviewTask = (t) => canApproveTask(t) || canRejectTask(t);
  const canPickTask = (t) => t.assigneeId == null && t.status === 'TODO' && !isReviewerOf(t);

  const canMoveCard = (t) => {
    if (t.assigneeId == null) return false;
    if (t.status === 'COMPLETED') return canApproveTask(t);
    if (t.status === 'IN_REVIEW' || t.status === 'QA_TESTING') return isAssigneeOf(t) || canReviewTask(t);
    return isAssigneeOf(t) && canUpdateStatus;
  };

  const [view, setView] = useState(urlSearch?.view === 'kanban' ? 'kanban' : 'table');
  const [projectId, setProjectId] = useState(routeProjectId || '');
  const [priority, setPriority] = useState('');
  const [status, setStatus] = useState(urlSearch?.status || '');
  const [search, setSearch] = useState('');
  const [overdueOnly, setOverdueOnly] = useState(Boolean(urlSearch?.overdueOnly));
  const [page, setPage] = useState(0);

  useEffect(() => {
    if (urlSearch?.status !== undefined) setStatus(urlSearch.status || '');
    if (urlSearch?.overdueOnly !== undefined) setOverdueOnly(urlSearch.overdueOnly === true || urlSearch.overdueOnly === 'true');
    if (urlSearch?.view === 'kanban' || urlSearch?.view === 'table') setView(urlSearch.view);
    setPage(0);
  }, [urlSearch?.status, urlSearch?.overdueOnly, urlSearch?.view]);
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

    if ((from === 'IN_REVIEW' && targetStatus === 'QA_TESTING') || (from === 'QA_TESTING' && targetStatus === 'COMPLETED')) {
      if (isAssigneeOf(task)) {
        setActionError('You cannot approve your own task. Waiting for Reviewer/QA.');
        return;
      }
      if (!canApproveTask(task)) {
        setActionError('Only a Reviewer / QA Tester / TASK_APPROVE holder or Admin can advance this task.');
        return;
      }
      approveMutation.mutate(task.id);
      return;
    }

    if (targetStatus === 'COMPLETED') {
      setActionError('Tasks must pass Code Review and QA Testing before COMPLETED.');
      return;
    }

    if (targetStatus === 'QA_TESTING') {
      setActionError('Tasks must pass Code Review before moving to QA Testing.');
      return;
    }

    if ((from === 'IN_REVIEW' || from === 'QA_TESTING') && targetStatus === 'IN_PROGRESS') {
      // Reviewer sending back requires a reason!
      if (canRejectTask(task)) {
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
      if (!canApproveTask(task)) {
        setActionError('Only the assigned Reviewer (' + task.reviewerName + '), a TASK_APPROVE holder, or Admin can reopen this task.');
        return;
      }
      statusMutation.mutate({ id: task.id, target: 'IN_PROGRESS' });
      return;
    }

    if (!isAssigneeOf(task)) {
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
          <h1 className="page-title">Tasks</h1>
          <p className="page-subtitle">
            View all tasks by project in Table view, or switch to Kanban Board to drag and update statuses.
          </p>
        </div>
        <div className="header-actions">
          <div className="segmented" role="tablist" aria-label="Task view mode">
            <button
              type="button"
              role="tab"
              aria-selected={view === 'table'}
              className={`segmented-btn ${view === 'table' ? 'active' : ''}`}
              onClick={() => setView('table')}
            >
              <List size={14} /> Table
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={view === 'kanban'}
              className={`segmented-btn ${view === 'kanban' ? 'active' : ''}`}
              onClick={() => setView('kanban')}
            >
              <KanbanSquare size={14} /> Kanban
            </button>
          </div>
          {canCreate && (
            <Link to="/tasks/new" className="btn btn-primary">
              <Plus size={14} /> Create Task
            </Link>
          )}
        </div>
      </div>

      <ErrorAlert message={actionError || tasksQuery.error?.message} />

      <div className="kanban-toolbar">
        <div style={{ position: 'relative', flex: '1 1 200px', maxWidth: 290 }}>
          <Search size={14} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--color-text-muted)', pointerEvents: 'none' }} />
          <input
            className="input"
            style={{ paddingLeft: 30, maxWidth: 'none' }}
            placeholder="Search key or title..."
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(0); }}
          />
        </div>
        <Select
          className="select"
          value={projectId}
          onChange={(e) => { setProjectId(e.target.value); setPage(0); }}
        >
          <option value="">All Projects</option>
          {(projectsQuery.data || []).map((p) => (
            <option key={p.id} value={p.id}>{p.name}</option>
          ))}
        </Select>
        <Select
          className="select"
          value={priority}
          onChange={(e) => { setPriority(e.target.value); setPage(0); }}
        >
          <option value="">All Priorities</option>
          <option value="LOW">LOW</option>
          <option value="MEDIUM">MEDIUM</option>
          <option value="HIGH">HIGH</option>
          <option value="CRITICAL">CRITICAL</option>
        </Select>
        {view === 'table' && (
          <Select
            className="select"
            value={status}
            onChange={(e) => { setStatus(e.target.value); setPage(0); }}
          >
            <option value="">All Statuses</option>
            {COLUMNS.map((c) => (
              <option key={c.key} value={c.key}>{c.label}</option>
            ))}
          </Select>
        )}
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 500, color: 'var(--color-text-secondary)', cursor: 'pointer', marginLeft: 'auto', whiteSpace: 'nowrap' }}>
          <input
            type="checkbox"
            checked={overdueOnly}
            style={{ accentColor: 'var(--color-primary)' }}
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
                  <span className="kanban-col-count">{colTasks.length}</span>
                </div>
                <div className="kanban-cards-list">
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
                      <div className="kanban-card-top">
                        <span className="kanban-key">{t.taskKey}</span>
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                          {isMine && <span className="badge badge-primary">Mine</span>}
                          {!isMine && t.assigneeId == null && <span className="badge badge-warning">Open</span>}
                          <PriorityBadge priority={t.priority} />
                          <Link
                            to="/tasks/$taskId"
                            params={{ taskId: String(t.id) }}
                            className="kanban-view-btn"
                            title="View task details"
                            aria-label={`View details for ${t.title}`}
                            onClick={(e) => e.stopPropagation()}
                          >
                            <Eye size={13} />
                          </Link>
                        </div>
                      </div>

                      <Link to="/tasks/$taskId" params={{ taskId: String(t.id) }} className="kanban-title">
                        {t.title}
                      </Link>

                      <span className="kanban-project-chip" title={t.projectName}>{t.projectName}</span>

                      <div className="kanban-footer">
                        <div className="kanban-assignee-wrap" title={`Assignee: ${t.assigneeName} | Reviewer: ${t.reviewerName}`}>
                          <span className={`kanban-mini-avatar ${t.assigneeId == null ? 'unassigned' : ''}`}>
                            {t.assigneeId == null ? '?' : getInitials(t.assigneeName)}
                          </span>
                          <div className="kanban-assignee-text">
                            <span className={`kanban-person-name ${t.assigneeId == null ? 'unassigned' : ''}`}>
                              {t.assigneeName}
                            </span>
                            <span className="kanban-reviewer-sub">Rev: {t.reviewerName}</span>
                          </div>
                        </div>
                        <span className={`kanban-date ${t.overdue ? 'overdue' : ''}`}>
                          <Calendar size={11} />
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

                      {t.status === 'TODO' && t.assigneeId != null && (isMine && canUpdateStatus) && (
                        <button
                          className="btn btn-secondary btn-sm btn-block"
                          disabled={statusMutation.isPending}
                          onClick={() => statusMutation.mutate({ id: t.id, target: 'IN_PROGRESS' })}
                        >
                          Start Work
                        </button>
                      )}

                      {t.status === 'IN_PROGRESS' && (isMine && canUpdateStatus) && (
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

                      {(t.status === 'IN_REVIEW' || t.status === 'QA_TESTING') && (
                        reviewerAction ? (
                          <div className="kanban-actions">
                            {canRejectTask(t) && (
                              <button
                                className="btn btn-danger btn-sm"
                                style={{ flex: 1 }}
                                onClick={() => { setRejectError(''); setRejectReason(''); setRejectModalTask(t); }}
                              >
                                {t.status === 'QA_TESTING' ? 'Fail' : 'Reject'}
                              </button>
                            )}
                            {canApproveTask(t) && (
                              <button
                                className="btn btn-success btn-sm"
                                style={{ flex: 1 }}
                                disabled={approveMutation.isPending}
                                onClick={() => approveMutation.mutate(t.id)}
                              >
                                {t.status === 'QA_TESTING' ? 'QA Pass' : 'Pass'}
                              </button>
                            )}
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
                          <Link
                            to="/tasks/$taskId"
                            params={{ taskId: String(t.id) }}
                            title={t.status === 'QA_TESTING' ? 'Waiting for QA Testing' : `Waiting for ${t.reviewerName}`}
                            className="btn btn-secondary btn-sm btn-block"
                          >
                            {t.status === 'QA_TESTING' ? 'In QA' : 'In Review'}
                          </Link>
                        )
                      )}

                      {t.status === 'COMPLETED' && canApproveTask(t) && (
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
                  <div className="kanban-empty">Drop a task here</div>
                )}
                </div>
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
                      <div className="cell-sub">
                        {t.taskKey} {t.overdue && <span className="badge badge-danger" style={{ marginLeft: 4 }}>Overdue</span>}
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
