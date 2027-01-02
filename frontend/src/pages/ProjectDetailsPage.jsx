import { Select } from '../components/CustomSelect';
import { useState } from 'react';
import { Link, useNavigate, useParams } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Edit2, FolderPlus, KanbanSquare, Layers, Plus, Trash2, Users, X } from 'lucide-react';
import { projectsApi, tasksApi, teamsApi } from '../api/services';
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
  const [selectedTeamId, setSelectedTeamId] = useState('');

  const canAssignTeam = hasPermission('TEAM_ASSIGN_PROJECT');
  const canDelete = hasPermission('PROJECT_DELETE');
  const canCreateTask = hasPermission('TASK_CREATE');

  const projectQuery = useQuery({
    queryKey: ['projects', projectId],
    queryFn: () => projectsApi.get(projectId),
  });
  const assignedTeamsQuery = useQuery({
    queryKey: ['teams', 'by-project', projectId],
    queryFn: () => teamsApi.byProject(projectId),
  });
  const allTeamsQuery = useQuery({
    queryKey: ['teams', 'list'],
    queryFn: () => teamsApi.list(),
    enabled: canAssignTeam,
  });
  const assignTeamMutation = useMutation({
    mutationFn: (teamId) => teamsApi.assignToProject(teamId, projectId),
    onSuccess: (res) => {
      setSelectedTeamId('');
      setSuccess(`Team assigned: ${res.added} member(s) added, ${res.skippedAlreadyMembers} already in project.`);
      setError('');
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      queryClient.invalidateQueries({ queryKey: ['teams'] });
    },
    onError: (err) => setError(extractErrorMessage(err)),
  });
  const unassignTeamMutation = useMutation({
    mutationFn: (teamId) => teamsApi.unassignFromProject(teamId, projectId),
    onSuccess: () => {
      setSuccess('Team removed from project.');
      setError('');
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      queryClient.invalidateQueries({ queryKey: ['teams'] });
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
  const assignedTeams = assignedTeamsQuery.data || [];
  const assignedTeamIds = new Set(assignedTeams.map((t) => t.id));
  const availableTeams = (allTeamsQuery.data || []).filter((t) => !assignedTeamIds.has(t.id));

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
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 4, flexWrap: 'wrap' }}>
            <span className="badge badge-neutral">{project.projectCode}</span>
            <ProjectStatusBadge status={project.status} teamCount={assignedTeams.length} />
            {assignedTeams.map((t) => (
              <span key={t.id} className="badge badge-primary">
                <Users size={11} /> {t.name}
              </span>
            ))}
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
          <Link to="/projects/$projectId/sprints" params={{ projectId }} className="btn btn-secondary">
            <Layers size={15} /> Sprints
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
          <div style={{ marginTop: 18, paddingTop: 16, borderTop: '1px solid var(--color-border)' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
              <strong style={{ fontSize: 13.5 }}>Assigned Teams ({assignedTeams.length})</strong>
              <Link to="/projects/$projectId/members" params={{ projectId }} style={{ fontSize: 12.5, fontWeight: 600 }}>
                View all members →
              </Link>
            </div>
            {assignedTeams.length > 0 ? (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: canAssignTeam ? 14 : 0 }}>
                {assignedTeams.map((t) => (
                  <div
                    key={t.id}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 8,
                      padding: '6px 10px',
                      borderRadius: 9,
                      background: 'var(--color-primary-soft)',
                      border: '1px solid var(--color-primary-border)',
                      fontSize: 12.5,
                      fontWeight: 600,
                    }}
                  >
                    <Users size={13} />
                    <span>{t.name} ({t.memberCount})</span>
                    {canAssignTeam && (
                      <button
                        type="button"
                        onClick={() => unassignTeamMutation.mutate(t.id)}
                        disabled={unassignTeamMutation.isPending}
                        style={{ border: 'none', background: 'transparent', cursor: 'pointer', display: 'inline-flex', color: 'var(--color-text-muted)', padding: 0 }}
                        title="Remove team from project"
                      >
                        <X size={13} />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <div style={{ fontSize: 12.5, color: 'var(--color-text-muted)', marginBottom: canAssignTeam ? 12 : 0 }}>
                No team assigned to this project yet.
              </div>
            )}

            {canAssignTeam && availableTeams.length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', gap: 12 }}>
                <div style={{ minWidth: 260, flex: 1, maxWidth: 380 }}>
                  <label className="form-label" style={{ display: 'block', marginBottom: 6 }}>
                    Assign a Team
                  </label>
                  <Select
                    className="select"
                    value={selectedTeamId}
                    onChange={(e) => setSelectedTeamId(e.target.value)}
                  >
                    <option value="">Choose a team...</option>
                    {availableTeams.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name} ({t.memberCount} member(s) · Lead: {t.leadName || 'None'})
                      </option>
                    ))}
                  </Select>
                </div>
                <button
                  className="btn btn-primary"
                  disabled={!selectedTeamId || assignTeamMutation.isPending}
                  onClick={() => assignTeamMutation.mutate(Number(selectedTeamId))}
                >
                  <FolderPlus size={15} /> {assignTeamMutation.isPending ? 'Assigning...' : 'Assign Team'}
                </button>
              </div>
            )}
          </div>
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
                  <Select className="select" value={editForm.status} onChange={(e) => setEditForm({ ...editForm, status: e.target.value })}>
                    <option value="PLANNED">Not Assigned / Not Started</option>
                    <option value="ACTIVE">Active</option>
                    <option value="ON_HOLD">On Hold</option>
                    <option value="COMPLETED">Completed</option>
                    <option value="CANCELLED">Cancelled</option>
                  </Select>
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
