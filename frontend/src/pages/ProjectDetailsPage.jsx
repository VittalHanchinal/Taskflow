import { useState } from 'react';
import { Link, useNavigate, useParams } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Edit2, KanbanSquare, Plus, Trash2, Users } from 'lucide-react';
import { projectsApi, tasksApi, usersApi } from '../api/services';
import { useAuth } from '../auth/AuthContext';
import { extractErrorMessage } from '../api/axiosInstance';
import { PriorityBadge, ProjectStatusBadge, TaskStatusBadge } from '../components/Badges';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { ErrorAlert, LoadingState, ProgressBar, StatCard, SuccessAlert } from '../components/UI';
import { formatDate } from '../utils/format';

export function ProjectDetailsPage() {
  const { projectId } = useParams({ strict: false });
  const { user, hasPermission } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [editForm, setEditForm] = useState(null);
  const [selectedManagerId, setSelectedManagerId] = useState('');

  const isAdmin = hasPermission('PROJECT_ASSIGN_PM');
  const canDelete = hasPermission('PROJECT_DELETE');
  const canCreateTask = hasPermission('TASK_CREATE');

  const projectQuery = useQuery({
    queryKey: ['projects', projectId],
    queryFn: () => projectsApi.get(projectId),
  });
  const managersQuery = useQuery({
    queryKey: ['users', 'managers', 'active'],
    queryFn: () => usersApi.list({ role: 'PROJECT_MANAGER', active: true, size: 100 }),
    enabled: isAdmin,
  });
  const assignManagerMutation = useMutation({
    mutationFn: (managerId) => projectsApi.assignManager(projectId, managerId),
    onSuccess: () => {
      setSelectedManagerId('');
      setSuccess('Project manager updated successfully.');
      setError('');
      queryClient.invalidateQueries({ queryKey: ['projects'] });
    },
    onError: (err) => setError(extractErrorMessage(err)),
  });
  const progressQuery = useQuery({
    queryKey: ['tasks', 'progress', projectId],
    queryFn: () => tasksApi.projectProgress(projectId),
  });
  const tasksQuery = useQuery({
    queryKey: ['tasks', 'by-project', projectId],
    queryFn: () => tasksApi.list({ projectId, page: 0, size: 50, sortBy: 'dueDate', sortDir: 'asc' }),
  });

  const updateMutation = useMutation({
    mutationFn: (payload) => projectsApi.update(projectId, payload),
    onSuccess: () => {
      setEditing(false);
      setSuccess('Project updated successfully.');
      setError('');
      queryClient.invalidateQueries({ queryKey: ['projects'] });
    },
    onError: (err) => setError(extractErrorMessage(err)),
  });

  const deleteMutation = useMutation({
    mutationFn: () => projectsApi.remove(projectId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      navigate({ to: '/projects' });
    },
    onError: (err) => {
      setConfirmDelete(false);
      setError(extractErrorMessage(err));
    },
  });

  if (projectQuery.isLoading) return <LoadingState label="Loading project details..." />;
  if (projectQuery.error) return <ErrorAlert message={extractErrorMessage(projectQuery.error)} />;

  const project = projectQuery.data;
  const progress = progressQuery.data;
  const canManage = hasPermission('PROJECT_EDIT');

  const startEdit = () => {
    setEditForm({
      name: project.name,
      description: project.description || '',
      startDate: project.startDate,
      endDate: project.endDate,
      status: project.status,
    });
    setEditing(true);
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 4 }}>
            <span className="badge badge-neutral">{project.projectCode}</span>
            <ProjectStatusBadge status={project.status} />
          </div>
          <h1 className="page-title">{project.name}</h1>
          <p className="page-subtitle">
            Managed by <strong>{project.managerName}</strong> · {formatDate(project.startDate)} to {formatDate(project.endDate)}
          </p>
        </div>
        <div className="header-actions">
          <Link to="/projects/$projectId/members" params={{ projectId }} className="btn btn-secondary">
            <Users size={15} /> Members ({project.memberCount})
          </Link>
          <Link to="/projects/$projectId/board" params={{ projectId }} className="btn btn-secondary">
            <KanbanSquare size={15} /> Task Board
          </Link>
          {canManage && (
            <button className="btn btn-secondary" onClick={startEdit}><Edit2 size={15} /> Edit</button>
          )}
          {canCreateTask && (
            <Link to="/tasks/new" search={{ projectId }} className="btn btn-primary">
              <Plus size={15} /> Add Task
            </Link>
          )}
          {canDelete && (
            <button className="btn btn-danger" onClick={() => setConfirmDelete(true)}>
              <Trash2 size={15} /> Delete
            </button>
          )}
        </div>
      </div>

      <ErrorAlert message={error} />
      <SuccessAlert message={success} />

      <div className="stats-grid-3">
        <StatCard label="Total Tasks" value={progress?.totalTasks ?? project.totalTasks} />
        <StatCard label="Pending (TODO)" value={progress?.todoTasks ?? 0} />
        <StatCard label="In Progress" value={progress?.inProgressTasks ?? 0} />
        <StatCard label="In Review" value={progress?.inReviewTasks ?? 0} />
        <StatCard label="Completed" value={progress?.completedTasks ?? project.completedTasks} />
        <StatCard label="Overdue" value={progress?.overdueTasks ?? 0} />
      </div>

      <div className="card" style={{ marginBottom: 20 }}>
        <div className="card-body">
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10 }}>
            <strong>Completion Progress (Live from Task Service)</strong>
            <span style={{ color: 'var(--color-text-muted)', fontSize: 13 }}>
              {progress?.completedTasks ?? 0} of {progress?.totalTasks ?? 0} tasks completed
            </span>
          </div>
          <ProgressBar value={progress?.completionPercentage ?? project.completionPercentage} />
          {project.description && (
            <p style={{ marginTop: 16, color: 'var(--color-text-secondary)', whiteSpace: 'pre-wrap' }}>
              {project.description}
            </p>
          )}
          {isAdmin && (
            <div style={{ marginTop: 18, paddingTop: 16, borderTop: '1px solid var(--color-border)', display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', gap: 12 }}>
              <div style={{ minWidth: 260, flex: 1, maxWidth: 380 }}>
                <label className="form-label" style={{ display: 'block', marginBottom: 6 }}>
                  Assign / Change Project Manager
                </label>
                <select
                  className="select"
                  value={selectedManagerId}
                  onChange={(e) => setSelectedManagerId(e.target.value)}
                >
                  <option value="">Current: {project.managerName}</option>
                  {(managersQuery.data?.content || []).map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.fullName} ({m.email})
                    </option>
                  ))}
                </select>
              </div>
              <button
                className="btn btn-primary"
                disabled={!selectedManagerId || assignManagerMutation.isPending}
                onClick={() => assignManagerMutation.mutate(Number(selectedManagerId))}
              >
                {assignManagerMutation.isPending ? 'Updating...' : 'Assign Manager'}
              </button>
            </div>
          )}
        </div>
      </div>

      {editing && editForm && (
        <div className="card" style={{ marginBottom: 20 }}>
          <div className="card-header"><h2 className="card-title">Edit Project</h2></div>
          <div className="card-body">
            <form onSubmit={(e) => { e.preventDefault(); updateMutation.mutate(editForm); }}>
              <div className="grid-2">
                <div className="form-group">
                  <label className="form-label">Project Name</label>
                  <input className="input" required value={editForm.name} onChange={(e) => setEditForm({ ...editForm, name: e.target.value })} />
                </div>
                <div className="form-group">
                  <label className="form-label">Status</label>
                  <select className="select" value={editForm.status} onChange={(e) => setEditForm({ ...editForm, status: e.target.value })}>
                    <option value="PLANNED">Planned</option>
                    <option value="ACTIVE">Active</option>
                    <option value="ON_HOLD">On Hold</option>
                    <option value="COMPLETED">Completed</option>
                    <option value="CANCELLED">Cancelled</option>
                  </select>
                </div>
              </div>
              <div className="form-group">
                <label className="form-label">Description</label>
                <textarea className="textarea" value={editForm.description} onChange={(e) => setEditForm({ ...editForm, description: e.target.value })} />
              </div>
              <div className="grid-2">
                <div className="form-group">
                  <label className="form-label">Start Date</label>
                  <input className="input" type="date" required value={editForm.startDate} onChange={(e) => setEditForm({ ...editForm, startDate: e.target.value })} />
                </div>
                <div className="form-group">
                  <label className="form-label">End Date</label>
                  <input className="input" type="date" required value={editForm.endDate} onChange={(e) => setEditForm({ ...editForm, endDate: e.target.value })} />
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                <button type="button" className="btn btn-secondary" onClick={() => setEditing(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={updateMutation.isPending}>
                  {updateMutation.isPending ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <div className="card">
        <div className="card-header">
          <h2 className="card-title">Project Tasks</h2>
          <Link to="/projects/$projectId/board" params={{ projectId }} className="btn btn-ghost btn-sm">Open Kanban</Link>
        </div>
        <div className="table-wrapper">
          <table className="data-table">
            <thead>
              <tr>
                <th>Key</th>
                <th>Title</th>
                <th>Assignee</th>
                <th>Priority</th>
                <th>Status</th>
                <th>Due Date</th>
              </tr>
            </thead>
            <tbody>
              {(tasksQuery.data?.content || []).map((t) => (
                <tr key={t.id}>
                  <td style={{ fontWeight: 600, fontSize: 12, color: 'var(--color-text-muted)' }}>{t.taskKey}</td>
                  <td>
                    <Link to="/tasks/$taskId" params={{ taskId: String(t.id) }} style={{ fontWeight: 600 }}>
                      {t.title}
                    </Link>
                    {t.overdue && <span className="badge badge-danger" style={{ marginLeft: 8 }}>Overdue</span>}
                  </td>
                  <td>{t.assigneeName}</td>
                  <td><PriorityBadge priority={t.priority} /></td>
                  <td><TaskStatusBadge status={t.status} /></td>
                  <td>{formatDate(t.dueDate)}</td>
                </tr>
              ))}
              {!tasksQuery.data?.content?.length && (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', padding: 28, color: 'var(--color-text-muted)' }}>
                    No tasks in this project yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <ConfirmDialog
        open={confirmDelete}
        title="Delete Project"
        message={`Delete "${project.name}"? TaskFlow prevents deletion if any active tasks remain.`}
        confirmLabel="Delete Project"
        loading={deleteMutation.isPending}
        onCancel={() => setConfirmDelete(false)}
        onConfirm={() => deleteMutation.mutate()}
      />
    </div>
  );
}
