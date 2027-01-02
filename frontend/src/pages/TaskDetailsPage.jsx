import { Select } from '../components/CustomSelect';
import { useState } from 'react';
import { Link, useNavigate, useParams } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  CheckCircle2,
  Edit2,
  History,
  MessageSquare,
  Plus,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { projectsApi, tasksApi } from '../api/services';
import { useAuth } from '../auth/AuthContext';
import { extractErrorMessage } from '../api/axiosInstance';
import { PriorityBadge, TaskStatusBadge } from '../components/Badges';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { ErrorAlert, LoadingState, SuccessAlert } from '../components/UI';
import { formatDate, formatDateTime } from '../utils/format';

export function TaskDetailsPage() {
  const { taskId } = useParams({ strict: false });
  const { user, hasPermission } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [error, setError] = useState('');
  const [rejectError, setRejectError] = useState('');
  const [success, setSuccess] = useState('');
  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editForm, setEditForm] = useState(null);
  const [newAssigneeId, setNewAssigneeId] = useState('');
  const [newReviewerId, setNewReviewerId] = useState('');
  const [subtaskTitle, setSubtaskTitle] = useState('');
  const [subtaskPriority, setSubtaskPriority] = useState('MEDIUM');

  const taskQuery = useQuery({ queryKey: ['tasks', taskId], queryFn: () => tasksApi.get(taskId) });
  const task = taskQuery.data;

  const canApprove = hasPermission('TASK_APPROVE');
  const canReject = hasPermission('TASK_REJECT');
  const canEdit = hasPermission('TASK_EDIT');
  const canDelete = hasPermission('TASK_DELETE');
  const isAdmin = user?.role === 'ADMIN';
  const isManagerOrAdmin = canEdit || canApprove || canReject || isAdmin;
  const membersQuery = useQuery({
    queryKey: ['projects', String(task?.projectId), 'members'],
    queryFn: () => projectsApi.members(task.projectId),
    enabled: Boolean(task?.projectId) && isManagerOrAdmin,
  });
  const canCreateTask = hasPermission('TASK_CREATE');
  const isParentTask = task != null && task.parentTaskId == null;

  const subtasksQuery = useQuery({
    queryKey: ['tasks', taskId, 'subtasks'],
    queryFn: () => tasksApi.subtasks(taskId),
    enabled: Boolean(task) && isParentTask,
  });

  const createSubtaskMutation = useMutation({
    mutationFn: () =>
      tasksApi.create({
        projectId: task.projectId,
        parentTaskId: task.id,
        title: subtaskTitle.trim(),
        description: null,
        assigneeId: null,
        reviewerId: task.reviewerId || user?.id,
        priority: subtaskPriority,
        startDate: task.startDate,
        dueDate: task.dueDate,
      }),
    onSuccess: () => {
      setSubtaskTitle('');
      setSubtaskPriority('MEDIUM');
      setSuccess('Subtask created in Unassigned pool.');
      setError('');
      invalidateAll();
    },
    onError: (err) => setError(extractErrorMessage(err)),
  });

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['tasks'] });
    queryClient.invalidateQueries({ queryKey: ['projects'] });
    queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    queryClient.invalidateQueries({ queryKey: ['workload'] });
  };

  const statusMutation = useMutation({
    mutationFn: ({ target }) => tasksApi.updateStatus(taskId, target),
    onSuccess: () => { setSuccess('Task status updated.'); setError(''); invalidateAll(); },
    onError: (err) => setError(extractErrorMessage(err)),
  });

  const approveMutation = useMutation({
    mutationFn: () => tasksApi.approve(taskId),
    onSuccess: () => { setSuccess('Task approved and marked COMPLETED.'); setError(''); invalidateAll(); },
    onError: (err) => setError(extractErrorMessage(err)),
  });

  const rejectMutation = useMutation({
    mutationFn: (reason) => tasksApi.reject(taskId, reason),
    onSuccess: () => {
      setRejectOpen(false);
      setRejectError('');
      setRejectReason('');
      setSuccess('Task rejected and returned to IN_PROGRESS.');
      setError('');
      invalidateAll();
    },
    onError: (err) => setRejectError(extractErrorMessage(err)),
  });

  const updateMutation = useMutation({
    mutationFn: (payload) => tasksApi.update(taskId, payload),
    onSuccess: () => { setEditing(false); setSuccess('Task updated.'); setError(''); invalidateAll(); },
    onError: (err) => setError(extractErrorMessage(err)),
  });

  const claimMutation = useMutation({
    mutationFn: () => tasksApi.claim(taskId),
    onSuccess: () => { setSuccess('Task picked and moved to IN_PROGRESS.'); setError(''); invalidateAll(); },
    onError: (err) => setError(extractErrorMessage(err)),
  });

  const reviewerMutation = useMutation({
    mutationFn: (reviewerId) => tasksApi.assignReviewer(taskId, reviewerId),
    onSuccess: () => { setNewReviewerId(''); setSuccess('Reviewer updated.'); setError(''); invalidateAll(); },
    onError: (err) => setError(extractErrorMessage(err)),
  });

  const reassignMutation = useMutation({
    mutationFn: (assigneeId) => tasksApi.reassign(taskId, assigneeId),
    onSuccess: () => { setNewAssigneeId(''); setSuccess('Task reassigned.'); setError(''); invalidateAll(); },
    onError: (err) => setError(extractErrorMessage(err)),
  });

  const deleteMutation = useMutation({
    mutationFn: () => tasksApi.remove(taskId),
    onSuccess: () => { invalidateAll(); navigate({ to: '/tasks/board' }); },
    onError: (err) => { setConfirmDelete(false); setError(extractErrorMessage(err)); },
  });

  if (taskQuery.isLoading) return <LoadingState label="Loading task..." />;
  if (taskQuery.error) return <ErrorAlert message={extractErrorMessage(taskQuery.error)} />;

  const isAssignee = task.assigneeId != null && task.assigneeId === user?.id;
  const isReviewer = task.reviewerId != null && task.reviewerId === user?.id;
  const canApproveThis = !isAssignee && (isReviewer || canApprove || isAdmin);
  const canRejectThis = !isAssignee && (isReviewer || canReject || isAdmin);
  const canReviewThis = canApproveThis || canRejectThis;
  const canPickThis = task.assigneeId == null && task.status === 'TODO' && !isReviewer;
  const canMoveOwn = isAssignee && hasPermission('TASK_UPDATE_STATUS');
  const canProgress = task.assigneeId != null && canMoveOwn;

  const startEdit = () => {
    setEditForm({
      title: task.title,
      description: task.description || '',
      priority: task.priority,
      startDate: task.startDate,
      dueDate: task.dueDate,
    });
    setEditing(true);
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6, flexWrap: 'wrap' }}>
            <span className="badge badge-neutral">{task.taskKey}</span>
            <TaskStatusBadge status={task.status} />
            <PriorityBadge priority={task.priority} />
            {task.overdue && <span className="badge badge-danger"><AlertTriangle size={12} /> Overdue</span>}
          </div>
          <h1 className="page-title">{task.title}</h1>
          <p className="page-subtitle">
            Project:{' '}
            <Link to="/projects/$projectId" params={{ projectId: String(task.projectId) }}>
              {task.projectName}
            </Link>
            {task.parentTaskId && (
              <>
                {' · '}Parent:{' '}
                <Link to="/tasks/$taskId" params={{ taskId: String(task.parentTaskId) }}>
                  Task #{task.parentTaskId}
                </Link>
              </>
            )}
          </p>
        </div>

        <div className="header-actions">
          {canPickThis && (
            <button className="btn btn-primary" onClick={() => claimMutation.mutate()} disabled={claimMutation.isPending}>
              Pick Task
            </button>
          )}
          {canProgress && task.status === 'TODO' && (
            <button className="btn btn-primary" onClick={() => statusMutation.mutate({ target: 'IN_PROGRESS' })} disabled={statusMutation.isPending}>
              Start Progress
            </button>
          )}
          {canProgress && task.status === 'IN_PROGRESS' && (
            <>
              <button className="btn btn-secondary" onClick={() => statusMutation.mutate({ target: 'TODO' })} disabled={statusMutation.isPending}>
                Back to To Do
              </button>
              <button className="btn btn-primary" onClick={() => statusMutation.mutate({ target: 'IN_REVIEW' })} disabled={statusMutation.isPending}>
                Submit for Code Review
              </button>
            </>
          )}
          {isAssignee && (task.status === 'IN_REVIEW' || task.status === 'QA_TESTING') && (
            <button className="btn btn-secondary" onClick={() => statusMutation.mutate({ target: 'IN_PROGRESS' })} disabled={statusMutation.isPending}>
              Pull Back to In Progress
            </button>
          )}
          {canApproveThis && task.status === 'COMPLETED' && (
            <button className="btn btn-secondary" onClick={() => statusMutation.mutate({ target: 'IN_PROGRESS' })} disabled={statusMutation.isPending}>
              Reopen Task
            </button>
          )}
          {(task.status === 'IN_REVIEW' || task.status === 'QA_TESTING') && canReviewThis && (
            <>
              {canApproveThis && (
                <button className="btn btn-success" onClick={() => approveMutation.mutate()} disabled={approveMutation.isPending}>
                  <CheckCircle2 size={15} /> {task.status === 'QA_TESTING' ? 'QA Pass (Complete)' : 'Pass Code Review → QA'}
                </button>
              )}
              {canRejectThis && (
                <button className="btn btn-danger" onClick={() => { setRejectError(''); setRejectOpen(true); }}>
                  <XCircle size={15} /> {task.status === 'QA_TESTING' ? 'Fail QA (Bug)' : 'Reject'}
                </button>
              )}
            </>
          )}
          {canEdit && (
            <button className="btn btn-secondary" onClick={startEdit}><Edit2 size={15} /> Edit</button>
          )}
          {canDelete && (
            <button className="btn btn-danger" onClick={() => setConfirmDelete(true)}><Trash2 size={15} /></button>
          )}
        </div>
      </div>

      <div className="tabs">
        <Link to="/tasks/$taskId" params={{ taskId }} className="tab-link active">Overview</Link>
        <Link to="/tasks/$taskId/comments" params={{ taskId }} className="tab-link">
          <MessageSquare size={14} style={{ verticalAlign: -2, marginRight: 5 }} /> Comments
        </Link>
        <Link to="/tasks/$taskId/activity" params={{ taskId }} className="tab-link">
          <History size={14} style={{ verticalAlign: -2, marginRight: 5 }} /> Activity History
        </Link>
      </div>

      <ErrorAlert message={error} />
      <SuccessAlert message={success} />

      {task.lastRejectionReason && task.status !== 'COMPLETED' && (
        <div className="alert alert-warning">
          <AlertTriangle size={17} style={{ flexShrink: 0, marginTop: 1 }} />
          <div>
            <strong>Previous Rejection Reason:</strong> {task.lastRejectionReason}
          </div>
        </div>
      )}

      {editing && editForm ? (
        <div className="card" style={{ marginBottom: 20 }}>
          <div className="card-header"><h2 className="card-title">Edit Task</h2></div>
          <div className="card-body">
            <form onSubmit={(e) => { e.preventDefault(); updateMutation.mutate(editForm); }}>
              <div className="form-group">
                <label className="form-label">Title</label>
                <input className="input" required value={editForm.title} onChange={(e) => setEditForm({ ...editForm, title: e.target.value })} />
              </div>
              <div className="form-group">
                <label className="form-label">Description</label>
                <textarea className="textarea" value={editForm.description} onChange={(e) => setEditForm({ ...editForm, description: e.target.value })} />
              </div>
              <div className="grid-2">
                <div className="form-group">
                  <label className="form-label">Priority</label>
                  <Select className="select" value={editForm.priority} onChange={(e) => setEditForm({ ...editForm, priority: e.target.value })}>
                    <option value="LOW">LOW</option>
                    <option value="MEDIUM">MEDIUM</option>
                    <option value="HIGH">HIGH</option>
                    <option value="CRITICAL">CRITICAL</option>
                  </Select>
                </div>
                <div />
                <div className="form-group">
                  <label className="form-label">Start Date</label>
                  <input className="input" type="date" required value={editForm.startDate} onChange={(e) => setEditForm({ ...editForm, startDate: e.target.value })} />
                </div>
                <div className="form-group">
                  <label className="form-label">Due Date</label>
                  <input className="input" type="date" required value={editForm.dueDate} onChange={(e) => setEditForm({ ...editForm, dueDate: e.target.value })} />
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                <button type="button" className="btn btn-secondary" onClick={() => setEditing(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={updateMutation.isPending}>Save Changes</button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      <div className="two-col">
        <div className="card">
          <div className="card-header"><h2 className="card-title">Description</h2></div>
          <div className="card-body">
            <p style={{ whiteSpace: 'pre-wrap', color: task.description ? 'var(--color-text-secondary)' : 'var(--color-text-muted)' }}>
              {task.description || 'No description provided for this task.'}
            </p>
          </div>
        </div>

        <div className="card">
          <div className="card-header"><h2 className="card-title">Task Metadata</h2></div>
          <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div>
              <strong>Assignee:</strong>{' '}
              <span style={{ color: task.assigneeId == null ? '#c2410c' : 'inherit', fontWeight: task.assigneeId == null ? 600 : 400 }}>
                {task.assigneeName}
              </span>
              {task.assigneeEmail ? ` (${task.assigneeEmail})` : ''}
            </div>
            <div><strong>Reviewer:</strong> {task.reviewerName}</div>
            <div><strong>Created By:</strong> {task.createdByName}</div>
            <div><strong>Start Date:</strong> {formatDate(task.startDate)}</div>
            <div>
              <strong>Due Date:</strong>{' '}
              <span style={{ color: task.overdue ? 'var(--color-danger)' : 'inherit', fontWeight: task.overdue ? 600 : 400 }}>
                {formatDate(task.dueDate)}
              </span>
            </div>
            <div><strong>Submitted:</strong> {formatDateTime(task.submittedAt)}</div>
            <div><strong>Completed:</strong> {formatDateTime(task.completedAt)}</div>
            <div><strong>Last Updated:</strong> {formatDateTime(task.updatedAt)}</div>

            {isManagerOrAdmin && membersQuery.data?.length > 0 && (
              <>
                <div style={{ borderTop: '1px solid var(--color-border)', paddingTop: 12, marginTop: 4 }}>
                  <label className="form-label" style={{ display: 'block', marginBottom: 6 }}>Assign / Reassign Task</label>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <Select className="select" value={newAssigneeId} onChange={(e) => setNewAssigneeId(e.target.value)}>
                      <option value="">Select member...</option>
                      <option value="UNASSIGNED">Unassigned (Return to Pool)</option>
                      {membersQuery.data
                        .filter((m) => m.userId !== task.reviewerId)
                        .map((m) => (
                          <option key={m.userId} value={m.userId}>{m.fullName}</option>
                        ))}
                    </Select>
                    <button
                      className="btn btn-secondary"
                      disabled={!newAssigneeId || reassignMutation.isPending}
                      onClick={() => reassignMutation.mutate(newAssigneeId === 'UNASSIGNED' ? null : Number(newAssigneeId))}
                    >
                      Save
                    </button>
                  </div>
                </div>

                <div style={{ borderTop: '1px solid var(--color-border)', paddingTop: 12 }}>
                  <label className="form-label" style={{ display: 'block', marginBottom: 6 }}>Change Reviewer</label>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <Select className="select" value={newReviewerId} onChange={(e) => setNewReviewerId(e.target.value)}>
                      <option value="">Current: {task.reviewerName}</option>
                      {membersQuery.data
                        .filter((m) => m.userId !== task.assigneeId)
                        .map((m) => (
                          <option key={m.userId} value={m.userId}>{m.fullName}</option>
                        ))}
                    </Select>
                    <button
                      className="btn btn-secondary"
                      disabled={!newReviewerId || reviewerMutation.isPending}
                      onClick={() => reviewerMutation.mutate(Number(newReviewerId))}
                    >
                      Set
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
      {isParentTask && (
        <div className="card" style={{ marginTop: 14 }}>
          <div className="card-header">
            <h2 className="card-title">
              Subtasks
              <span className="dash-count-pill">{subtasksQuery.data?.length ?? 0}</span>
            </h2>
          </div>
          <div className="card-body">
            {canCreateTask && (
              <form
                style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 14 }}
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!subtaskTitle.trim()) return;
                  createSubtaskMutation.mutate();
                }}
              >
                <input
                  className="input"
                  style={{ flex: '1 1 260px' }}
                  placeholder="Add a subtask (e.g., Build JWT endpoint, Write QA tests)..."
                  value={subtaskTitle}
                  onChange={(e) => setSubtaskTitle(e.target.value)}
                  maxLength={180}
                />
                <Select
                  className="select"
                  value={subtaskPriority}
                  onChange={(e) => setSubtaskPriority(e.target.value)}
                >
                  <option value="LOW">LOW</option>
                  <option value="MEDIUM">MEDIUM</option>
                  <option value="HIGH">HIGH</option>
                  <option value="CRITICAL">CRITICAL</option>
                </Select>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={!subtaskTitle.trim() || createSubtaskMutation.isPending}
                >
                  <Plus size={14} /> {createSubtaskMutation.isPending ? 'Adding...' : 'Add Subtask'}
                </button>
              </form>
            )}

            <div className="table-wrapper">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Subtask</th>
                    <th>Assignee</th>
                    <th>Priority</th>
                    <th>Status</th>
                    <th>Due</th>
                  </tr>
                </thead>
                <tbody>
                  {(subtasksQuery.data || []).map((s) => (
                    <tr key={s.id}>
                      <td>
                        <Link to="/tasks/$taskId" params={{ taskId: String(s.id) }} style={{ fontWeight: 600 }}>
                          {s.title}
                        </Link>
                        <div className="cell-sub">{s.taskKey}</div>
                      </td>
                      <td style={{ color: s.assigneeId == null ? '#c2410c' : 'inherit', fontWeight: s.assigneeId == null ? 600 : 400 }}>
                        {s.assigneeName}
                      </td>
                      <td><PriorityBadge priority={s.priority} /></td>
                      <td><TaskStatusBadge status={s.status} /></td>
                      <td>{formatDate(s.dueDate)}</td>
                    </tr>
                  ))}
                  {!subtasksQuery.data?.length && (
                    <tr>
                      <td colSpan={5} style={{ textAlign: 'center', color: 'var(--color-text-muted)', padding: 20 }}>
                        No subtasks yet. Split this task into smaller steps above.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}


      {rejectOpen && (
        <div className="modal-backdrop" onClick={() => { setRejectError(''); setRejectOpen(false); }}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="card-title">Reject Task Submission</h3>
              <button className="btn btn-ghost btn-sm" onClick={() => { setRejectError(''); setRejectOpen(false); }}><X size={16} /></button>
            </div>
            <form onSubmit={(e) => { e.preventDefault(); setRejectError(''); rejectMutation.mutate(rejectReason); }}>
              <div className="modal-body">
                <ErrorAlert message={rejectError} />
                <p style={{ color: 'var(--color-text-secondary)', marginBottom: 12 }}>
                  This task will move back to <strong>IN_PROGRESS</strong>. Please explain what needs to be fixed.
                </p>
                <textarea
                  className="textarea"
                  required
                  placeholder="Enter rejection reason..."
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                />
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => { setRejectError(''); setRejectOpen(false); }}>Cancel</button>
                <button type="submit" className="btn btn-danger" disabled={rejectMutation.isPending || !rejectReason.trim()}>
                  {rejectMutation.isPending ? 'Rejecting...' : 'Reject Task'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirmDelete}
        title="Delete Task"
        message={`Permanently delete "${task.title}"? This will also remove its comments and activity history.`}
        confirmLabel="Delete Task"
        loading={deleteMutation.isPending}
        onCancel={() => setConfirmDelete(false)}
        onConfirm={() => deleteMutation.mutate()}
      />
    </div>
  );
}
