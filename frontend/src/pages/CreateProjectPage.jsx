import { useState } from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { projectsApi, usersApi } from '../api/services';
import { useAuth } from '../auth/AuthContext';
import { extractErrorMessage } from '../api/axiosInstance';
import { ErrorAlert } from '../components/UI';

export function CreateProjectPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const isAdmin = user?.role === 'ADMIN';

  const [error, setError] = useState('');
  const [form, setForm] = useState({
    projectCode: '',
    name: '',
    description: '',
    startDate: new Date().toISOString().slice(0, 10),
    endDate: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
    status: 'PLANNED',
    managerId: isAdmin ? '' : String(user?.id || ''),
  });

  const managersQuery = useQuery({
    queryKey: ['users', 'managers'],
    queryFn: () => usersApi.list({ role: 'PROJECT_MANAGER', active: true, size: 100 }),
    enabled: isAdmin,
  });

  const createMutation = useMutation({
    mutationFn: projectsApi.create,
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      navigate({ to: '/projects/$projectId', params: { projectId: String(created.id) } });
    },
    onError: (err) => setError(extractErrorMessage(err)),
  });

  const handleSubmit = (e) => {
    e.preventDefault();
    setError('');
    if (form.endDate < form.startDate) {
      setError('End date cannot be earlier than start date.');
      return;
    }
    createMutation.mutate({
      projectCode: form.projectCode.trim().toUpperCase(),
      name: form.name.trim(),
      description: form.description.trim() || null,
      startDate: form.startDate,
      endDate: form.endDate,
      status: form.status,
      managerId: isAdmin && form.managerId ? Number(form.managerId) : undefined,
    });
  };

  return (
    <div style={{ maxWidth: 740 }}>
      <div className="page-header">
        <div>
          <h1 className="page-title">Create Project</h1>
          <p className="page-subtitle">Define project scope, timeline, and manager ownership.</p>
        </div>
        <Link to="/projects" className="btn btn-secondary">Back to Projects</Link>
      </div>

      <div className="card">
        <div className="card-body">
          <ErrorAlert message={error} />
          <form onSubmit={handleSubmit}>
            <div className="grid-2">
              <div className="form-group">
                <label className="form-label">Project Code</label>
                <input
                  className="input"
                  placeholder="e.g., TF-PORTAL"
                  required
                  maxLength={32}
                  value={form.projectCode}
                  onChange={(e) => setForm({ ...form, projectCode: e.target.value })}
                />
                <span className="form-hint">Unique short identifier used as task key prefix.</span>
              </div>
              <div className="form-group">
                <label className="form-label">Status</label>
                <select className="select" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                  <option value="PLANNED">Planned</option>
                  <option value="ACTIVE">Active</option>
                  <option value="ON_HOLD">On Hold</option>
                </select>
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">Project Name</label>
              <input
                className="input"
                placeholder="Customer Portal Redesign"
                required
                maxLength={150}
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </div>

            <div className="form-group">
              <label className="form-label">Description</label>
              <textarea
                className="textarea"
                placeholder="Outline goals, deliverables, and milestones..."
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
              />
            </div>

            <div className="grid-2">
              <div className="form-group">
                <label className="form-label">Start Date</label>
                <input
                  className="input"
                  type="date"
                  required
                  value={form.startDate}
                  onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label className="form-label">End Date</label>
                <input
                  className="input"
                  type="date"
                  required
                  value={form.endDate}
                  onChange={(e) => setForm({ ...form, endDate: e.target.value })}
                />
              </div>
            </div>

            {isAdmin && (
              <div className="form-group">
                <label className="form-label">Assign Project Manager</label>
                <select
                  className="select"
                  required
                  value={form.managerId}
                  onChange={(e) => setForm({ ...form, managerId: e.target.value })}
                >
                  <option value="">Select a Project Manager...</option>
                  {(managersQuery.data?.content || []).map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.fullName} ({m.email})
                    </option>
                  ))}
                </select>
                {!managersQuery.data?.content?.length && (
                  <span className="form-hint">Tip: You can promote a user to PROJECT_MANAGER in User Management.</span>
                )}
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 8 }}>
              <Link to="/projects" className="btn btn-secondary">Cancel</Link>
              <button type="submit" className="btn btn-primary" disabled={createMutation.isPending}>
                {createMutation.isPending ? 'Creating...' : 'Create Project'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
