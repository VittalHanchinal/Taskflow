import { useState } from 'react';
import { Link, useNavigate, useSearch } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Calendar, CheckCircle2, Layers, Plus, UserCheck, Users } from 'lucide-react';
import { projectsApi, sprintsApi, tasksApi } from '../api/services';
import { extractErrorMessage } from '../api/axiosInstance';
import { Select } from '../components/CustomSelect';
import { ErrorAlert } from '../components/UI';

const PRIORITIES = [
  { value: 'LOW', label: 'Low', color: '#475569', bg: '#f1f5f9', border: '#cbd5e1' },
  { value: 'MEDIUM', label: 'Medium', color: '#1d4ed8', bg: '#eff6ff', border: '#bfdbfe' },
  { value: 'HIGH', label: 'High', color: '#b45309', bg: '#fffbeb', border: '#fde68a' },
  { value: 'CRITICAL', label: 'Critical', color: '#b91c1c', bg: '#fef2f2', border: '#fecaca' },
];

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
    sprintId: '',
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

  const sprintsQuery = useQuery({
    queryKey: ['sprints', form.projectId],
    queryFn: () => sprintsApi.byProject(form.projectId),
    enabled: Boolean(form.projectId),
  });

  const createMutation = useMutation({
    mutationFn: async (payload) => {
      const created = await tasksApi.create(payload);
      if (form.sprintId) {
        try {
          await sprintsApi.assignTask(created.id, Number(form.sprintId));
        } catch {
          // Task was still created cleanly in Backlog
        }
      }
      return created;
    },
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: ['tasks'] });
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      queryClient.invalidateQueries({ queryKey: ['sprints'] });
      navigate({ to: '/tasks/$taskId', params: { taskId: String(created.id) } });
    },
    onError: (err) => setError(extractErrorMessage(err)),
  });

  const handleSubmit = (e) => {
    e.preventDefault();
    setError('');
    if (!form.projectId) {
      setError('Please select a project.');
      return;
    }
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
  const sprints = (sprintsQuery.data || []).filter((s) => s.status !== 'COMPLETED');

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Create Task</h1>
          <p className="page-subtitle">Define work, pick priority &amp; sprint, and assign ownership in one clean view.</p>
        </div>
        <Link to="/tasks/board" className="btn btn-secondary">
          <ArrowLeft size={15} /> Back to Board
        </Link>
      </div>

      <ErrorAlert message={error} />

      <form onSubmit={handleSubmit}>
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.55fr) minmax(290px, 0.95fr)', gap: 18, alignItems: 'start' }}>
          {/* LEFT: Main Task Details */}
          <div className="card">
            <div className="card-header">
              <div>
                <h2 className="card-title">Task Details</h2>
                <p className="card-subtitle">Give the team clear context so they can pick up and deliver smoothly.</p>
              </div>
            </div>
            <div className="card-body">
              <div className="form-group">
                <label className="form-label">Project *</label>
                <Select
                  className="select"
                  required
                  value={form.projectId}
                  onChange={(e) => setForm({ ...form, projectId: e.target.value, assigneeId: '', reviewerId: '', sprintId: '' })}
                >
                  <option value="">Select a project...</option>
                  {(projectsQuery.data?.content || []).map((p) => (
                    <option key={p.id} value={p.id}>{p.name} ({p.projectCode})</option>
                  ))}
                </Select>
              </div>

              <div className="form-group">
                <label className="form-label">Task Title *</label>
                <input
                  className="input"
                  style={{ fontSize: 15, fontWeight: 600, padding: '10px 13px' }}
                  placeholder="e.g., Implement UPI refund webhook retries"
                  required
                  maxLength={180}
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                />
              </div>

              <div className="form-group">
                <label className="form-label">Description &amp; Acceptance Criteria</label>
                <textarea
                  className="textarea"
                  style={{ minHeight: 150, lineHeight: 1.55 }}
                  placeholder="Describe what needs to be built, edge cases, and expected behavior..."
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                />
              </div>

              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label" style={{ display: 'block', marginBottom: 8 }}>Priority</label>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 8 }}>
                  {PRIORITIES.map((p) => {
                    const active = form.priority === p.value;
                    return (
                      <button
                        key={p.value}
                        type="button"
                        onClick={() => setForm({ ...form, priority: p.value })}
                        style={{
                          padding: '9px 10px',
                          borderRadius: 10,
                          border: active ? `1.5px solid ${p.color}` : '1px solid var(--color-border)',
                          background: active ? p.bg : '#ffffff',
                          color: active ? p.color : 'var(--color-text-secondary)',
                          fontFamily: 'inherit',
                          fontSize: 12.5,
                          fontWeight: active ? 700 : 600,
                          cursor: 'pointer',
                          transition: 'all 0.14s ease',
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: 6,
                        }}
                      >
                        {active && <CheckCircle2 size={13} />}
                        {p.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* RIGHT: Assignment, Sprint & Schedule */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className="card">
              <div className="card-header">
                <h2 className="card-title" style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                  <Users size={16} style={{ color: 'var(--color-primary)' }} /> Assignment
                </h2>
              </div>
              <div className="card-body">
                <div className="form-group">
                  <label className="form-label">Assignee</label>
                  <Select
                    className="select"
                    disabled={!form.projectId || membersQuery.isLoading}
                    value={form.assigneeId}
                    onChange={(e) => setForm({ ...form, assigneeId: e.target.value })}
                  >
                    <option value="">
                      {!form.projectId
                        ? 'Select a project first...'
                        : 'Unassigned (Open Pool)'}
                    </option>
                    {members.map((m) => (
                      <option key={m.userId} value={m.userId}>
                        {m.fullName}{m.jobTitle ? ` — ${m.jobTitle}` : ''}
                      </option>
                    ))}
                  </Select>
                  {form.projectId && !membersQuery.isLoading && !members.length ? (
                    <span className="form-hint">
                      No members yet — leave unassigned or{' '}
                      <Link to="/projects/$projectId/members" params={{ projectId: form.projectId }}>assign a team</Link>.
                    </span>
                  ) : (
                    <span className="form-hint">Leave blank to place in the open pool so team members can pick it.</span>
                  )}
                </div>

                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label" style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                    <UserCheck size={13} style={{ color: 'var(--color-primary)' }} /> Reviewer (Code Review)
                  </label>
                  <Select
                    className="select"
                    disabled={!form.projectId || membersQuery.isLoading}
                    value={form.reviewerId}
                    onChange={(e) => setForm({ ...form, reviewerId: e.target.value })}
                  >
                    <option value="">Default: Me (Creator)</option>
                    {members
                      .filter((m) => String(m.userId) !== String(form.assigneeId))
                      .map((m) => (
                        <option key={m.userId} value={m.userId}>
                          {m.fullName}{m.jobTitle ? ` — ${m.jobTitle}` : ''}
                        </option>
                      ))}
                  </Select>
                  <span className="form-hint">Must be different from Assignee (no self-approval).</span>
                </div>
              </div>
            </div>

            <div className="card">
              <div className="card-header">
                <h2 className="card-title" style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                  <Calendar size={16} style={{ color: 'var(--color-primary)' }} /> Schedule &amp; Sprint
                </h2>
              </div>
              <div className="card-body">
                <div className="form-group">
                  <label className="form-label" style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                    <Layers size={13} style={{ color: 'var(--color-primary)' }} /> Sprint (Optional)
                  </label>
                  <Select
                    className="select"
                    disabled={!form.projectId || sprintsQuery.isLoading}
                    value={form.sprintId}
                    onChange={(e) => setForm({ ...form, sprintId: e.target.value })}
                  >
                    <option value="">
                      {!form.projectId ? 'Select a project first...' : 'Product Backlog (No Sprint)'}
                    </option>
                    {sprints.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}{s.status === 'ACTIVE' ? ' (Active)' : ''}
                      </option>
                    ))}
                  </Select>
                </div>

                <div className="grid-2">
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label">Start Date</label>
                    <input
                      className="input"
                      type="date"
                      required
                      value={form.startDate}
                      onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                    />
                  </div>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label">Due Date</label>
                    <input
                      className="input"
                      type="date"
                      required
                      value={form.dueDate}
                      onChange={(e) => setForm({ ...form, dueDate: e.target.value })}
                    />
                  </div>
                </div>
              </div>
            </div>

            <div
              style={{
                padding: '11px 14px',
                borderRadius: 12,
                background: 'linear-gradient(135deg, #fff7ed 0%, #fffaf5 100%)',
                border: '1px solid var(--color-primary-border)',
                fontSize: 11.5,
                color: '#9a3412',
                lineHeight: 1.45,
              }}
            >
              <strong>Workflow:</strong> To Do → In Progress → Code Review → QA Testing → Completed
            </div>
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            justifyContent: 'flex-end',
            gap: 10,
            marginTop: 18,
            paddingTop: 14,
            borderTop: '1px solid rgba(15, 23, 42, 0.07)',
          }}
        >
          <Link to="/tasks/board" className="btn btn-secondary">Cancel</Link>
          <button type="submit" className="btn btn-primary" disabled={createMutation.isPending}>
            <Plus size={15} /> {createMutation.isPending ? 'Creating...' : 'Create Task'}
          </button>
        </div>
      </form>
    </div>
  );
}
