import { useState } from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { projectsApi, usersApi } from '../api/services';
import { useAuth } from '../auth/AuthContext';
import { extractErrorMessage } from '../api/axiosInstance';
import { RoleBadge } from '../components/Badges';
import { ErrorAlert } from '../components/UI';

export function CreateProjectPage() {
  const { user, hasPermission } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const isAdmin = hasPermission('PROJECT_ASSIGN_PM');

  const [error, setError] = useState('');
  const [memberSearch, setMemberSearch] = useState('');
  const [selectedMembers, setSelectedMembers] = useState({}); // { [userId]: 'MEMBER' | 'LEAD' }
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

  const usersQuery = useQuery({
    queryKey: ['users', 'active-picklist'],
    queryFn: () => usersApi.list({ active: true, size: 100 }),
  });

  const createMutation = useMutation({
    mutationFn: async (payload) => {
      const created = await projectsApi.create(payload);
      const memberEntries = Object.entries(selectedMembers);
      if (memberEntries.length > 0) {
        const results = await Promise.allSettled(
          memberEntries.map(([userId, projectRole]) =>
            projectsApi.addMember(created.id, {
              userId: Number(userId),
              projectRole,
            })
          )
        );
        const failed = results.filter((r) => r.status === 'rejected').length;
        return { created, failed };
      }
      return { created, failed: 0 };
    },
    onSuccess: ({ created, failed }) => {
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      if (failed > 0) {
        setError(`Project created, but ${failed} member(s) could not be added. You can add them from the Members tab.`);
        return;
      }
      navigate({ to: '/projects/$projectId', params: { projectId: String(created.id) } });
    },
    onError: (err) => setError(extractErrorMessage(err)),
  });

  const toggleMember = (userId) => {
    setSelectedMembers((prev) => {
      const next = { ...prev };
      if (next[userId]) {
        delete next[userId];
      } else {
        next[userId] = 'MEMBER';
      }
      return next;
    });
  };

  const setMemberRole = (userId, projectRole) => {
    setSelectedMembers((prev) => ({ ...prev, [userId]: projectRole }));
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
      managerId: isAdmin && form.managerId ? Number(form.managerId) : undefined,
    });
  };

  const selectedCount = Object.keys(selectedMembers).length;
  const filteredUsers = (usersQuery.data?.content || []).filter((u) => {
    if (!memberSearch.trim()) return true;
    const q = memberSearch.trim().toLowerCase();
    return (
      (u.fullName || '').toLowerCase().includes(q) ||
      (u.email || '').toLowerCase().includes(q) ||
      (u.role || '').toLowerCase().includes(q)
    );
  });

  return (
    <div style={{ maxWidth: 820 }}>
      <div className="page-header">
        <div>
          <h1 className="page-title">Create Project</h1>
          <p className="page-subtitle">Define project scope, timeline, manager ownership, and initial team members.</p>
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

            {/* Add Initial Project Members (optional) */}
            <div className="form-group" style={{ marginTop: 8 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <label className="form-label" style={{ margin: 0 }}>
                  Add Project Members <span style={{ color: 'var(--color-text-muted)', fontWeight: 400 }}>(optional)</span>
                </label>
                <span className="badge badge-primary">{selectedCount} selected</span>
              </div>

              <input
                className="input"
                placeholder="Search active users by name, email, or role..."
                value={memberSearch}
                onChange={(e) => setMemberSearch(e.target.value)}
                style={{ marginBottom: 10 }}
              />

              <div
                style={{
                  border: '1px solid var(--color-border)',
                  borderRadius: 10,
                  maxHeight: 240,
                  overflowY: 'auto',
                  background: '#fafafa',
                }}
              >
                {usersQuery.isLoading ? (
                  <div style={{ padding: 16, color: 'var(--color-text-muted)', fontSize: 13 }}>Loading active users...</div>
                ) : !filteredUsers.length ? (
                  <div style={{ padding: 16, color: 'var(--color-text-muted)', fontSize: 13 }}>No matching active users found.</div>
                ) : (
                  filteredUsers.map((u) => {
                    const checked = Boolean(selectedMembers[u.id]);
                    return (
                      <div
                        key={u.id}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 12,
                          padding: '10px 14px',
                          borderBottom: '1px solid var(--color-border)',
                          background: checked ? 'var(--color-primary-soft)' : '#ffffff',
                        }}
                      >
                        <label
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 10,
                            flex: 1,
                            cursor: 'pointer',
                            minWidth: 0,
                          }}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleMember(u.id)}
                          />
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontWeight: 600, fontSize: 13.5 }}>{u.fullName}</div>
                            <div style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>{u.email}</div>
                          </div>
                        </label>

                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <RoleBadge role={u.role} />
                          {checked && (
                            <select
                              className="select"
                              style={{ padding: '4px 8px', minWidth: 96, fontSize: 12 }}
                              value={selectedMembers[u.id]}
                              onChange={(e) => setMemberRole(u.id, e.target.value)}
                            >
                              <option value="MEMBER">Member</option>
                              <option value="LEAD">Lead</option>
                            </select>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
              <span className="form-hint">You can also add or remove members anytime later on the Project Members page.</span>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 14 }}>
              <Link to="/projects" className="btn btn-secondary">Cancel</Link>
              <button type="submit" className="btn btn-primary" disabled={createMutation.isPending}>
                {createMutation.isPending
                  ? 'Creating...'
                  : selectedCount > 0
                  ? `Create Project & Add ${selectedCount} Member${selectedCount > 1 ? 's' : ''}`
                  : 'Create Project'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
