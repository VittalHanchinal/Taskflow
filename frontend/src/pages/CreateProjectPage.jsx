import { Select } from '../components/CustomSelect';
import { useState } from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Users } from 'lucide-react';
import { projectsApi, teamsApi } from '../api/services';
import { extractErrorMessage } from '../api/axiosInstance';
import { ErrorAlert } from '../components/UI';

export function CreateProjectPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [error, setError] = useState('');
  const [selectedTeamIds, setSelectedTeamIds] = useState([]);
  const [form, setForm] = useState({
    projectCode: '',
    name: '',
    description: '',
    startDate: new Date().toISOString().slice(0, 10),
    endDate: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
    status: 'PLANNED',
  });

  const teamsQuery = useQuery({
    queryKey: ['teams', 'list'],
    queryFn: () => teamsApi.list(),
  });

  const createMutation = useMutation({
    mutationFn: async (payload) => {
      const created = await projectsApi.create(payload);
      if (selectedTeamIds.length > 0) {
        const results = await Promise.allSettled(
          selectedTeamIds.map((teamId) => teamsApi.assignToProject(teamId, created.id))
        );
        const failed = results.filter((r) => r.status === 'rejected').length;
        return { created, failed };
      }
      return { created, failed: 0 };
    },
    onSuccess: ({ created, failed }) => {
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      if (failed > 0) {
        setError(`Project created, but ${failed} team(s) could not be assigned. You can assign them from the Members page.`);
        return;
      }
      navigate({ to: '/projects/$projectId', params: { projectId: String(created.id) } });
    },
    onError: (err) => setError(extractErrorMessage(err)),
  });

  const toggleTeam = (teamId) => {
    setSelectedTeamIds((prev) =>
      prev.includes(teamId) ? prev.filter((id) => id !== teamId) : [...prev, teamId]
    );
  };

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
    });
  };

  const teams = teamsQuery.data || [];

  return (
    <div style={{ maxWidth: 820 }}>
      <div className="page-header">
        <div>
          <h1 className="page-title">Create Project</h1>
          <p className="page-subtitle">Create a project now and optionally assign team(s) — or assign them anytime later.</p>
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
                <Select className="select" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                  <option value="PLANNED">Planned</option>
                  <option value="ACTIVE">Active</option>
                  <option value="ON_HOLD">On Hold</option>
                </Select>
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

            <div className="form-group" style={{ marginTop: 8 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <label className="form-label" style={{ margin: 0 }}>
                  Assign Teams <span style={{ color: 'var(--color-text-muted)', fontWeight: 400 }}>(optional)</span>
                </label>
                <span className="badge badge-primary">{selectedTeamIds.length} selected</span>
              </div>

              <div
                style={{
                  border: '1px solid var(--color-border)',
                  borderRadius: 10,
                  maxHeight: 220,
                  overflowY: 'auto',
                  background: '#fafafa',
                }}
              >
                {teamsQuery.isLoading ? (
                  <div style={{ padding: 16, color: 'var(--color-text-muted)', fontSize: 13 }}>Loading teams...</div>
                ) : !teams.length ? (
                  <div style={{ padding: 16, color: 'var(--color-text-muted)', fontSize: 13 }}>
                    No teams created yet. You can create the project now and assign a team later from the{' '}
                    <Link to="/teams">Teams</Link> or Project Members page.
                  </div>
                ) : (
                  teams.map((t) => {
                    const checked = selectedTeamIds.includes(t.id);
                    return (
                      <label
                        key={t.id}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 12,
                          padding: '10px 14px',
                          borderBottom: '1px solid var(--color-border)',
                          cursor: 'pointer',
                          background: checked ? 'var(--color-primary-soft)' : '#ffffff',
                        }}
                      >
                        <span style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                          <input type="checkbox" checked={checked} onChange={() => toggleTeam(t.id)} />
                          <span style={{ minWidth: 0 }}>
                            <div style={{ fontWeight: 600, fontSize: 13 }}>{t.name}</div>
                            <div style={{ fontSize: 11.5, color: 'var(--color-text-muted)' }}>
                              Lead: {t.leadName || 'Not assigned'}
                            </div>
                          </span>
                        </span>
                        <span className="badge badge-neutral">
                          <Users size={11} /> {t.memberCount} member(s)
                        </span>
                      </label>
                    );
                  })
                )}
              </div>
              <span className="form-hint">You can also assign or update teams anytime later inside the project.</span>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 14 }}>
              <Link to="/projects" className="btn btn-secondary">Cancel</Link>
              <button type="submit" className="btn btn-primary" disabled={createMutation.isPending}>
                {createMutation.isPending
                  ? 'Creating...'
                  : selectedTeamIds.length > 0
                    ? `Create Project & Assign ${selectedTeamIds.length} Team${selectedTeamIds.length > 1 ? 's' : ''}`
                    : 'Create Project'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}