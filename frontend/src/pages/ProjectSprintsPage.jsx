import { Select } from '../components/CustomSelect';
import { useState } from 'react';
import { Link, useParams } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Play, Plus, Trash2 } from 'lucide-react';
import { projectsApi, sprintsApi, tasksApi } from '../api/services';
import { useAuth } from '../auth/AuthContext';
import { extractErrorMessage } from '../api/axiosInstance';
import { PriorityBadge, TaskStatusBadge } from '../components/Badges';
import { ErrorAlert, LoadingState, ProgressBar, SuccessAlert } from '../components/UI';
import { formatDate } from '../utils/format';

function addDays(dateStr, days) {
  const d = new Date(dateStr);
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

const SPRINT_BADGE = {
  PLANNED: { cls: 'badge-neutral', label: 'Planned' },
  ACTIVE: { cls: 'badge-primary', label: 'Active Sprint' },
  COMPLETED: { cls: 'badge-success', label: 'Completed' },
};

export function ProjectSprintsPage() {
  const { projectId } = useParams({ strict: false });
  const { hasPermission } = useAuth();
  const queryClient = useQueryClient();
  const canManage = hasPermission('TASK_CREATE');

  const today = new Date().toISOString().slice(0, 10);
  const [form, setForm] = useState({
    name: '',
    goal: '',
    startDate: today,
    endDate: addDays(today, 14),
  });
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const projectQuery = useQuery({ queryKey: ['projects', projectId], queryFn: () => projectsApi.get(projectId) });
  const sprintsQuery = useQuery({ queryKey: ['sprints', projectId], queryFn: () => sprintsApi.byProject(projectId) });
  const tasksQuery = useQuery({
    queryKey: ['tasks', 'by-project', projectId, 'sprints'],
    queryFn: () => tasksApi.list({ projectId, page: 0, size: 100, sortBy: 'dueDate', sortDir: 'asc' }),
  });

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['sprints', projectId] });
    queryClient.invalidateQueries({ queryKey: ['tasks'] });
  };

  const createMutation = useMutation({
    mutationFn: () =>
      sprintsApi.create({
        projectId: Number(projectId),
        name: form.name.trim(),
        goal: form.goal.trim() || null,
        startDate: form.startDate,
        endDate: form.endDate,
      }),
    onSuccess: () => {
      setShowForm(false);
      setForm({ name: '', goal: '', startDate: today, endDate: addDays(today, 14) });
      setError('');
      setSuccess('Sprint created successfully.');
      refresh();
    },
    onError: (err) => setError(extractErrorMessage(err)),
  });

  const startMutation = useMutation({
    mutationFn: (id) => sprintsApi.start(id),
    onSuccess: () => { setError(''); setSuccess('Sprint started!'); refresh(); },
    onError: (err) => setError(extractErrorMessage(err)),
  });

  const completeMutation = useMutation({
    mutationFn: (id) => sprintsApi.complete(id),
    onSuccess: () => {
      setError('');
      setSuccess('Sprint completed. Unfinished tasks returned to Backlog.');
      refresh();
    },
    onError: (err) => setError(extractErrorMessage(err)),
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => sprintsApi.remove(id),
    onSuccess: () => { setError(''); setSuccess('Sprint deleted. Its tasks moved back to Backlog.'); refresh(); },
    onError: (err) => setError(extractErrorMessage(err)),
  });

  const assignMutation = useMutation({
    mutationFn: ({ taskId, sprintId }) => sprintsApi.assignTask(taskId, sprintId),
    onSuccess: () => { setError(''); setSuccess('Task moved.'); refresh(); },
    onError: (err) => setError(extractErrorMessage(err)),
  });

  if (projectQuery.isLoading || sprintsQuery.isLoading || tasksQuery.isLoading) {
    return <LoadingState label="Loading sprints & backlog..." />;
  }

  const sprints = sprintsQuery.data || [];
  const allTasks = tasksQuery.data?.content || [];
  const activeOrPlannedSprints = sprints.filter((s) => s.status !== 'COMPLETED');
  const backlogTasks = allTasks.filter((t) => !t.sprintId);

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Sprints &amp; Backlog</h1>
          <p className="page-subtitle">
            {projectQuery.data?.name} ({projectQuery.data?.projectCode}) · Plan 2-week sprints and track delivery.
          </p>
        </div>
        <div className="header-actions">
          <Link to="/projects/$projectId" params={{ projectId }} className="btn btn-secondary">
            Back to Project
          </Link>
          <Link to="/projects/$projectId/board" params={{ projectId }} className="btn btn-secondary">
            Task Board
          </Link>
          {canManage && (
            <button className="btn btn-primary" onClick={() => setShowForm((v) => !v)}>
              <Plus size={15} /> Create Sprint
            </button>
          )}
        </div>
      </div>

      <ErrorAlert message={error} />
      <SuccessAlert message={success} />

      {showForm && canManage && (
        <div className="card" style={{ marginBottom: 18 }}>
          <div className="card-header">
            <h2 className="card-title">New Sprint</h2>
          </div>
          <div className="card-body">
            <form onSubmit={(e) => { e.preventDefault(); createMutation.mutate(); }}>
              <div className="grid-2">
                <div className="form-group">
                  <label className="form-label">Sprint Name</label>
                  <input
                    className="input"
                    required
                    placeholder="e.g., Sprint 1 — Login & Dashboard"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Sprint Goal (optional)</label>
                  <input
                    className="input"
                    placeholder="What should the team finish?"
                    value={form.goal}
                    onChange={(e) => setForm({ ...form, goal: e.target.value })}
                  />
                </div>
              </div>
              <div className="grid-2">
                <div className="form-group">
                  <label className="form-label">Start Date</label>
                  <input className="input" type="date" required value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} />
                </div>
                <div className="form-group">
                  <label className="form-label">End Date</label>
                  <input className="input" type="date" required value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} />
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowForm(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={createMutation.isPending}>
                  {createMutation.isPending ? 'Creating...' : 'Create Sprint'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Sprints */}
      <div style={{ display: 'grid', gap: 16, marginBottom: 20 }}>
        {!sprints.length ? (
          <div className="card">
            <div className="card-body" style={{ textAlign: 'center', color: 'var(--color-text-muted)', padding: 28 }}>
              No sprints yet. {canManage ? 'Click "Create Sprint" to plan your first 2-week sprint.' : 'Waiting for Scrum Master / Lead to create a sprint.'}
            </div>
          </div>
        ) : (
          sprints.map((s) => {
            const sprintTasks = allTasks.filter((t) => t.sprintId === s.id);
            const pct = s.totalTasks > 0 ? Math.round((s.completedTasks / s.totalTasks) * 100) : 0;
            const badge = SPRINT_BADGE[s.status] || SPRINT_BADGE.PLANNED;
            return (
              <div className="card" key={s.id}>
                <div className="card-header" style={{ flexWrap: 'wrap' }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <h2 className="card-title">{s.name}</h2>
                      <span className={`badge ${badge.cls}`}>{badge.label}</span>
                    </div>
                    <p className="card-subtitle">
                      {formatDate(s.startDate)} – {formatDate(s.endDate)}
                      {s.goal ? ` · ${s.goal}` : ''}
                    </p>
                  </div>
                  <div className="header-actions">
                    {canManage && s.status === 'PLANNED' && (
                      <button className="btn btn-primary btn-sm" onClick={() => startMutation.mutate(s.id)} disabled={startMutation.isPending}>
                        <Play size={13} /> Start Sprint
                      </button>
                    )}
                    {canManage && s.status === 'ACTIVE' && (
                      <button className="btn btn-success btn-sm" onClick={() => completeMutation.mutate(s.id)} disabled={completeMutation.isPending}>
                        <CheckCircle2 size={13} /> Complete Sprint
                      </button>
                    )}
                    {canManage && (
                      <button className="btn btn-danger btn-sm" onClick={() => deleteMutation.mutate(s.id)} disabled={deleteMutation.isPending} title="Delete Sprint">
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                </div>
                <div className="card-body">
                  <div style={{ marginBottom: 12 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, marginBottom: 6 }}>
                      <span><strong>{s.completedTasks}</strong> of <strong>{s.totalTasks}</strong> tasks completed</span>
                      <span>To Do: {s.todoTasks} · In Progress: {s.inProgressTasks} · Review/QA: {s.reviewTasks}</span>
                    </div>
                    <ProgressBar value={pct} />
                  </div>
                  {!sprintTasks.length ? (
                    <div style={{ fontSize: 12.5, color: 'var(--color-text-muted)' }}>
                      No tasks in this sprint yet. Move tasks from the Backlog below.
                    </div>
                  ) : (
                    <div className="table-wrapper">
                      <table className="data-table">
                        <thead>
                          <tr>
                            <th>Task</th>
                            <th>Assignee</th>
                            <th>Priority</th>
                            <th>Status</th>
                            <th>Due</th>
                            {canManage && s.status !== 'COMPLETED' && <th>Action</th>}
                          </tr>
                        </thead>
                        <tbody>
                          {sprintTasks.map((t) => (
                            <tr key={t.id}>
                              <td>
                                <Link to="/tasks/$taskId" params={{ taskId: String(t.id) }} style={{ fontWeight: 600 }}>
                                  {t.title}
                                </Link>
                                <div className="cell-sub">{t.taskKey}</div>
                              </td>
                              <td>{t.assigneeName}</td>
                              <td><PriorityBadge priority={t.priority} /></td>
                              <td><TaskStatusBadge status={t.status} /></td>
                              <td>{formatDate(t.dueDate)}</td>
                              {canManage && s.status !== 'COMPLETED' && (
                                <td>
                                  <button
                                    className="btn btn-ghost btn-sm"
                                    disabled={assignMutation.isPending}
                                    onClick={() => assignMutation.mutate({ taskId: t.id, sprintId: null })}
                                  >
                                    Move to Backlog
                                  </button>
                                </td>
                              )}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Product Backlog */}
      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Product Backlog ({backlogTasks.length})</h2>
            <p className="card-subtitle">Tasks not yet assigned to any sprint.</p>
          </div>
        </div>
        <div className="table-wrapper">
          <table className="data-table">
            <thead>
              <tr>
                <th>Task</th>
                <th>Assignee</th>
                <th>Priority</th>
                <th>Status</th>
                <th>Due</th>
                {canManage && activeOrPlannedSprints.length > 0 && <th>Add to Sprint</th>}
              </tr>
            </thead>
            <tbody>
              {backlogTasks.map((t) => (
                <tr key={t.id}>
                  <td>
                    <Link to="/tasks/$taskId" params={{ taskId: String(t.id) }} style={{ fontWeight: 600 }}>
                      {t.title}
                    </Link>
                    <div className="cell-sub">{t.taskKey}</div>
                  </td>
                  <td>{t.assigneeName}</td>
                  <td><PriorityBadge priority={t.priority} /></td>
                  <td><TaskStatusBadge status={t.status} /></td>
                  <td>{formatDate(t.dueDate)}</td>
                  {canManage && activeOrPlannedSprints.length > 0 && (
                    <td>
                      <Select
                        className="select"
                        style={{ padding: '4px 8px', fontSize: 12, minWidth: 160 }}
                        defaultValue=""
                        disabled={assignMutation.isPending}
                        onChange={(e) => {
                          if (!e.target.value) return;
                          assignMutation.mutate({ taskId: t.id, sprintId: Number(e.target.value) });
                        }}
                      >
                        <option value="">Select sprint...</option>
                        {activeOrPlannedSprints.map((s) => (
                          <option key={s.id} value={s.id}>{s.name}</option>
                        ))}
                      </Select>
                    </td>
                  )}
                </tr>
              ))}
              {!backlogTasks.length && (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', padding: 24, color: 'var(--color-text-muted)' }}>
                    Backlog is empty — all project tasks are in a sprint.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
