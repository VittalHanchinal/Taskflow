import { useState } from 'react';
import { Link, useNavigate, useSearch } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { projectsApi, tasksApi } from '../api/services';
import { extractErrorMessage } from '../api/axiosInstance';
import { ErrorAlert } from '../components/UI';

export function CreateTaskPage() {
  const searchParams = useSearch({ strict: false });
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [error, setError] = useState('');
  const [form, setForm] = useState({
    projectId: searchParams?.projectId ? String(searchParams.projectId) : '',
    title: '',
    description: '',
    assigneeId: '',
    reviewerId: '',
    priority: 'MEDIUM',
    startDate: new Date().toISOString().slice(0, 10),
    dueDate: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
  });

  const projectsQuery = useQuery({
    queryKey: ['projects', 'for-task-create'],
    queryFn: () => projectsApi.list({ page: 0, size: 100 }),
  });

  const membersQuery = useQuery({
    queryKey: ['projects', form.projectId, 'members'],
    queryFn: () => projectsApi.members(form.projectId),
    enabled: Boolean(form.projectId),
  });

  const createMutation = useMutation({
    mutationFn: tasksApi.create,
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: ['tasks'] });
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      navigate({ to: '/tasks/$taskId', params: { taskId: String(created.id) } });
    },
    onError: (err) => setError(extractErrorMessage(err)),
  });

  const handleSubmit = (e) => {
    e.preventDefault();
    setError('');
    if (form.dueDate < form.startDate) {
      setError('Due date cannot be earlier than start date.');
      return;
    }
    createMutation.mutate({
      projectId: Number(form.projectId),
      title: form.title.trim(),
      description: form.description.trim() || null,
      assigneeId: form.assigneeId ? Number(form.assigneeId) : null,
      reviewerId: form.reviewerId ? Number(form.reviewerId) : null,
      priority: form.priority,
      startDate: form.startDate,
      dueDate: form.dueDate,
    });
  };

  const members = membersQuery.data || [];

  return (
    <div style={{ maxWidth: 740 }}>
      <div className="page-header">
        <div>
          <h1 className="page-title">Create Task</h1>
          <p className="page-subtitle">Assign a task to a project member with priority and deadline.</p>
        </div>
        <Link to="/tasks/board" className="btn btn-secondary">Back to Board</Link>
      </div>

      <div className="card">
        <div className="card-body">
          <ErrorAlert message={error} />
          <form onSubmit={handleSubmit}>
            <div className="form-group">
              <label className="form-label">Project</label>
              <select
                className="select"
                required
                value={form.projectId}
                onChange={(e) => setForm({ ...form, projectId: e.target.value, assigneeId: '' })}
              >
                <option value="">Select a project...</option>
                {(projectsQuery.data?.content || []).map((p) => (
                  <option key={p.id} value={p.id}>{p.name} ({p.projectCode})</option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label className="form-label">Task Title</label>
              <input
                className="input"
                placeholder="Implement OAuth2 token rotation"
                required
                maxLength={180}
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
              />
            </div>

            <div className="form-group">
              <label className="form-label">Description</label>
              <textarea
                className="textarea"
                placeholder="Acceptance criteria and implementation notes..."
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
              />
            </div>

            <div className="grid-2">
              <div className="form-group">
                <label className="form-label">Assignee (Optional — Leave Unassigned for Pool)</label>
                <select
                  className="select"
                  disabled={!form.projectId || membersQuery.isLoading}
                  value={form.assigneeId}
                  onChange={(e) => setForm({ ...form, assigneeId: e.target.value })}
                >
                  <option value="">
                    {!form.projectId
                      ? 'Select a project first...'
                      : 'Unassigned (Pool — employees can Pick)'}
                  </option>
                  {members.map((m) => (
                    <option key={m.userId} value={m.userId}>{m.fullName} ({m.email})</option>
                  ))}
                </select>
                {form.projectId && !membersQuery.isLoading && !members.length && (
                  <span className="form-hint">
                    No members yet — you can still create it Unassigned, or{' '}
                    <Link to="/projects/$projectId/members" params={{ projectId: form.projectId }}>add members</Link>.
                  </span>
                )}
              </div>

              <div className="form-group">
                <label className="form-label">Reviewer (Who Approves / Rejects)</label>
                <select
                  className="select"
                  disabled={!form.projectId || membersQuery.isLoading}
                  value={form.reviewerId}
                  onChange={(e) => setForm({ ...form, reviewerId: e.target.value })}
                >
                  <option value="">Default: Me (Task Creator)</option>
                  {members
                    .filter((m) => String(m.userId) !== String(form.assigneeId))
                    .map((m) => (
                      <option key={m.userId} value={m.userId}>{m.fullName} ({m.email})</option>
                    ))}
                </select>
                <span className="form-hint">Must be different from Assignee (no self-approval).</span>
              </div>
            </div>

            <div className="grid-2">
              <div className="form-group">
                <label className="form-label">Priority</label>
                <select className="select" value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}>
                  <option value="LOW">LOW</option>
                  <option value="MEDIUM">MEDIUM</option>
                  <option value="HIGH">HIGH</option>
                  <option value="CRITICAL">CRITICAL</option>
                </select>
              </div>
              <div />
            </div>

            <div className="grid-2">
              <div className="form-group">
                <label className="form-label">Start Date</label>
                <input className="input" type="date" required value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} />
              </div>
              <div className="form-group">
                <label className="form-label">Due Date</label>
                <input className="input" type="date" required value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} />
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 8 }}>
              <Link to="/tasks/board" className="btn btn-secondary">Cancel</Link>
              <button type="submit" className="btn btn-primary" disabled={createMutation.isPending}>
                {createMutation.isPending ? 'Creating...' : 'Create Task'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
