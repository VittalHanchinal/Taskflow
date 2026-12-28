import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Edit2, FolderPlus, Plus, Trash2, UserPlus, Users, X } from 'lucide-react';
import { projectsApi, teamsApi, usersApi } from '../api/services';
import { useAuth } from '../auth/AuthContext';
import { extractErrorMessage } from '../api/axiosInstance';
import { RoleBadge } from '../components/Badges';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { EmptyState, ErrorAlert, LoadingState, SuccessAlert } from '../components/UI';
import { formatDate } from '../utils/format';

export function TeamsPage() {
  const { hasPermission } = useAuth();
  const queryClient = useQueryClient();
  const canCreate = hasPermission('TEAM_CREATE');
  const canEdit = hasPermission('TEAM_EDIT');
  const canDelete = hasPermission('TEAM_DELETE');
  const isAdmin = canEdit;
  const canAssignProject = hasPermission('TEAM_ASSIGN_PROJECT');

  const [search, setSearch] = useState('');
  const [selectedTeamId, setSelectedTeamId] = useState(null);
  const [error, setError] = useState('');
  const [createError, setCreateError] = useState('');
  const [editError, setEditError] = useState('');
  const [success, setSuccess] = useState('');

  const [showCreate, setShowCreate] = useState(false);
  const [createForm, setCreateForm] = useState({ name: '', description: '', leadId: '', memberIds: [] });

  const [showEdit, setShowEdit] = useState(false);
  const [editForm, setEditForm] = useState({ name: '', description: '', leadId: '' });

  const [addMemberUserId, setAddMemberUserId] = useState('');
  const [assignProjectId, setAssignProjectId] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmRemoveMember, setConfirmRemoveMember] = useState(null);

  const teamsQuery = useQuery({
    queryKey: ['teams', 'list', search],
    queryFn: () => teamsApi.list({ search: search || undefined }),
  });

  const teams = teamsQuery.data || [];
  const activeTeamId = selectedTeamId || (teams.length > 0 ? teams[0].id : null);

  const teamDetailQuery = useQuery({
    queryKey: ['teams', activeTeamId],
    queryFn: () => teamsApi.get(activeTeamId),
    enabled: Boolean(activeTeamId),
  });

  const usersQuery = useQuery({
    queryKey: ['users', 'active-picklist'],
    queryFn: () => usersApi.list({ active: true, size: 100 }),
    enabled: canCreate || canEdit,
  });

  const projectsQuery = useQuery({
    queryKey: ['projects', 'my'],
    queryFn: projectsApi.my,
    enabled: canAssignProject,
  });

  const createMutation = useMutation({
    mutationFn: teamsApi.create,
    onSuccess: (created) => {
      setShowCreate(false);
      setCreateError('');
      setCreateForm({ name: '', description: '', leadId: '', memberIds: [] });
      setSelectedTeamId(created.id);
      setSuccess(`Team "${created.name}" created.`);
      setError('');
      queryClient.invalidateQueries({ queryKey: ['teams'] });
    },
    onError: (err) => setCreateError(extractErrorMessage(err)),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, payload }) => teamsApi.update(id, payload),
    onSuccess: () => {
      setShowEdit(false);
      setEditError('');
      setSuccess('Team updated successfully.');
      setError('');
      queryClient.invalidateQueries({ queryKey: ['teams'] });
    },
    onError: (err) => setEditError(extractErrorMessage(err)),
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => teamsApi.remove(id),
    onSuccess: () => {
      setConfirmDelete(false);
      setSelectedTeamId(null);
      setSuccess('Team deleted.');
      setError('');
      queryClient.invalidateQueries({ queryKey: ['teams'] });
    },
    onError: (err) => {
      setConfirmDelete(false);
      setError(extractErrorMessage(err));
    },
  });

  const addMemberMutation = useMutation({
    mutationFn: ({ teamId, userId }) => teamsApi.addMember(teamId, userId),
    onSuccess: () => {
      setAddMemberUserId('');
      setSuccess('Member added to team.');
      setError('');
      queryClient.invalidateQueries({ queryKey: ['teams'] });
    },
    onError: (err) => setError(extractErrorMessage(err)),
  });

  const removeMemberMutation = useMutation({
    mutationFn: ({ teamId, userId }) => teamsApi.removeMember(teamId, userId),
    onSuccess: () => {
      setConfirmRemoveMember(null);
      setSuccess('Member removed from team.');
      setError('');
      queryClient.invalidateQueries({ queryKey: ['teams'] });
    },
    onError: (err) => {
      setConfirmRemoveMember(null);
      setError(extractErrorMessage(err));
    },
  });

  const assignProjectMutation = useMutation({
    mutationFn: ({ teamId, projectId }) => teamsApi.assignToProject(teamId, projectId),
    onSuccess: (res) => {
      setAssignProjectId('');
      setSuccess(`Assigned team to project: ${res.added} added, ${res.skippedAlreadyMembers} already member(s).`);
      setError('');
      queryClient.invalidateQueries({ queryKey: ['projects'] });
    },
    onError: (err) => setError(extractErrorMessage(err)),
  });

  const toggleCreateMember = (userId) => {
    setCreateForm((prev) => {
      const exists = prev.memberIds.includes(userId);
      return {
        ...prev,
        memberIds: exists ? prev.memberIds.filter((id) => id !== userId) : [...prev.memberIds, userId],
      };
    });
  };

  const activeTeam = teamDetailQuery.data;
  const existingIds = new Set((activeTeam?.members || []).map((m) => m.userId));
  const availableUsers = (usersQuery.data?.content || []).filter((u) => !existingIds.has(u.id));

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Teams</h1>
          <p className="page-subtitle">Group users into reusable teams and add an entire team to any project.</p>
        </div>
        {canCreate && (
          <button className="btn btn-primary" onClick={() => { setCreateError(''); setShowCreate(true); }}>
            <Plus size={15} /> Create Team
          </button>
        )}
      </div>

      <ErrorAlert message={error || teamsQuery.error?.message} />
      <SuccessAlert message={success} />

      <div className="toolbar">
        <input
          className="input"
          placeholder="Search teams..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {teamsQuery.isLoading ? (
        <LoadingState label="Loading teams..." />
      ) : !teams.length ? (
        <div className="card">
          <EmptyState
            title="No teams yet"
            description={canCreate ? 'Create a team like Backend Team or QA Team to group employees.' : 'You are not assigned to any team yet.'}
            action={canCreate && <button className="btn btn-primary" onClick={() => setShowCreate(true)}><Plus size={15} /> Create Team</button>}
          />
        </div>
      ) : (
        <div className="two-col" style={{ gridTemplateColumns: 'minmax(260px, 0.9fr) minmax(0, 1.8fr)' }}>
          {/* Team List */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {teams.map((t) => {
              const selected = t.id === activeTeamId;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => { setSelectedTeamId(t.id); setError(''); setSuccess(''); }}
                  style={{
                    textAlign: 'left',
                    padding: '16px 18px',
                    borderRadius: 14,
                    border: selected ? '1.5px solid var(--color-primary)' : '1px solid var(--color-border)',
                    background: selected ? 'var(--color-primary-soft)' : 'var(--color-surface)',
                    cursor: 'pointer',
                    boxShadow: 'var(--shadow-xs)',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <span style={{ fontWeight: 700, fontSize: 15, color: 'var(--color-text)' }}>{t.name}</span>
                    <span className="badge badge-primary">
                      <Users size={12} /> {t.memberCount}
                    </span>
                  </div>
                  {t.description && (
                    <div style={{ fontSize: 12.5, color: 'var(--color-text-secondary)', marginTop: 4 }}>
                      {t.description}
                    </div>
                  )}
                  <div style={{ fontSize: 12, color: 'var(--color-text-muted)', marginTop: 8 }}>
                    Lead: <strong>{t.leadName || 'Not assigned'}</strong>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Selected Team Details */}
          <div className="card">
            {teamDetailQuery.isLoading || !activeTeam ? (
              <LoadingState label="Loading team details..." />
            ) : (
              <>
                <div className="card-header" style={{ flexWrap: 'wrap' }}>
                  <div>
                    <h2 className="card-title">{activeTeam.name}</h2>
                    <p className="card-subtitle">
                      Lead: <strong>{activeTeam.leadName || 'Not assigned'}</strong> · {activeTeam.memberCount} member(s)
                    </p>
                  </div>
                  {(canEdit || canDelete) && (
                    <div className="header-actions">
                      {canEdit && (
                        <button
                          className="btn btn-secondary btn-sm"
                          onClick={() => {
                            setEditError('');
                            setEditForm({
                              name: activeTeam.name,
                              description: activeTeam.description || '',
                              leadId: activeTeam.leadId ? String(activeTeam.leadId) : '',
                            });
                            setShowEdit(true);
                          }}
                        >
                          <Edit2 size={14} /> Edit
                        </button>
                      )}
                      {canDelete && (
                        <button className="btn btn-danger btn-sm" onClick={() => setConfirmDelete(true)}>
                          <Trash2 size={14} /> Delete
                        </button>
                      )}
                    </div>
                  )}
                </div>

                <div className="card-body">
                  {activeTeam.description && (
                    <p style={{ color: 'var(--color-text-secondary)', marginBottom: 18 }}>{activeTeam.description}</p>
                  )}

                  {/* Assign Entire Team to a Project */}
                  {canAssignProject && activeTeam.members?.length > 0 && (
                    <div
                      style={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        gap: 10,
                        alignItems: 'flex-end',
                        padding: 14,
                        borderRadius: 10,
                        background: 'var(--color-primary-soft)',
                        border: '1px solid var(--color-primary-border)',
                        marginBottom: 18,
                      }}
                    >
                      <div style={{ flex: 1, minWidth: 220 }}>
                        <label className="form-label" style={{ display: 'block', marginBottom: 6 }}>
                          Assign Entire Team to a Project
                        </label>
                        <select className="select" value={assignProjectId} onChange={(e) => setAssignProjectId(e.target.value)}>
                          <option value="">Select project...</option>
                          {(projectsQuery.data || []).map((p) => (
                            <option key={p.id} value={p.id}>{p.name} ({p.projectCode})</option>
                          ))}
                        </select>
                      </div>
                      <button
                        className="btn btn-primary"
                        disabled={!assignProjectId || assignProjectMutation.isPending}
                        onClick={() => assignProjectMutation.mutate({ teamId: activeTeam.id, projectId: Number(assignProjectId) })}
                      >
                        <FolderPlus size={15} /> {assignProjectMutation.isPending ? 'Adding...' : 'Add Team to Project'}
                      </button>
                    </div>
                  )}

                  {/* Admin: Add single user to team */}
                  {isAdmin && (
                    <form
                      style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'flex-end', marginBottom: 18 }}
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (!addMemberUserId) return;
                        addMemberMutation.mutate({ teamId: activeTeam.id, userId: Number(addMemberUserId) });
                      }}
                    >
                      <div style={{ flex: 1, minWidth: 220 }}>
                        <label className="form-label" style={{ display: 'block', marginBottom: 6 }}>Add Member</label>
                        <select className="select" value={addMemberUserId} onChange={(e) => setAddMemberUserId(e.target.value)}>
                          <option value="">Select an active user...</option>
                          {availableUsers.map((u) => (
                            <option key={u.id} value={u.id}>{u.fullName} ({u.email}) — {u.role}</option>
                          ))}
                        </select>
                      </div>
                      <button type="submit" className="btn btn-secondary" disabled={!addMemberUserId || addMemberMutation.isPending}>
                        <UserPlus size={15} /> Add
                      </button>
                    </form>
                  )}

                  <div className="table-wrapper">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>Member</th>
                          <th>Role</th>
                          <th>Joined</th>
                          {isAdmin && <th>Action</th>}
                        </tr>
                      </thead>
                      <tbody>
                        {(activeTeam.members || []).map((m) => (
                          <tr key={m.id}>
                            <td>
                              <div style={{ fontWeight: 600 }}>
                                {m.fullName}
                                {activeTeam.leadId === m.userId && (
                                  <span className="badge badge-warning" style={{ marginLeft: 8 }}>Lead</span>
                                )}
                              </div>
                              <div style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>{m.email}</div>
                            </td>
                            <td><RoleBadge role={m.systemRole} /></td>
                            <td>{formatDate(m.joinedAt)}</td>
                            {isAdmin && (
                              <td>
                                <button
                                  className="btn btn-danger btn-sm"
                                  onClick={() => setConfirmRemoveMember({ teamId: activeTeam.id, userId: m.userId, name: m.fullName })}
                                >
                                  Remove
                                </button>
                              </td>
                            )}
                          </tr>
                        ))}
                        {!activeTeam.members?.length && (
                          <tr>
                            <td colSpan={isAdmin ? 4 : 3} style={{ textAlign: 'center', color: 'var(--color-text-muted)', padding: 28 }}>
                              No members in this team yet.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Create Team Modal */}
      {showCreate && (
        <div className="modal-backdrop" onClick={() => { setCreateError(''); setShowCreate(false); }}>
          <div className="modal-card" style={{ maxWidth: 560 }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="card-title">Create Team</h3>
              <button className="btn btn-ghost btn-sm" onClick={() => { setCreateError(''); setShowCreate(false); }}><X size={16} /></button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setCreateError('');
                createMutation.mutate({
                  name: createForm.name.trim(),
                  description: createForm.description.trim() || null,
                  leadId: createForm.leadId ? Number(createForm.leadId) : null,
                  memberIds: createForm.memberIds,
                });
              }}
            >
              <div className="modal-body" style={{ maxHeight: '68vh', overflowY: 'auto' }}>
                <ErrorAlert message={createError} />
                <div className="form-group">
                  <label className="form-label">Team Name</label>
                  <input
                    className="input"
                    required
                    placeholder="e.g., Backend Team"
                    value={createForm.name}
                    onChange={(e) => setCreateForm({ ...createForm, name: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Description</label>
                  <textarea
                    className="textarea"
                    style={{ minHeight: 72 }}
                    placeholder="What does this team work on?"
                    value={createForm.description}
                    onChange={(e) => setCreateForm({ ...createForm, description: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Team Lead (optional)</label>
                  <select className="select" value={createForm.leadId} onChange={(e) => setCreateForm({ ...createForm, leadId: e.target.value })}>
                    <option value="">None</option>
                    {(usersQuery.data?.content || []).map((u) => (
                      <option key={u.id} value={u.id}>{u.fullName} ({u.role})</option>
                    ))}
                  </select>
                </div>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label">Select Initial Members ({createForm.memberIds.length})</label>
                  <div style={{ border: '1px solid var(--color-border)', borderRadius: 10, maxHeight: 190, overflowY: 'auto' }}>
                    {(usersQuery.data?.content || []).map((u) => {
                      const checked = createForm.memberIds.includes(u.id);
                      return (
                        <label
                          key={u.id}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 10,
                            padding: '8px 12px',
                            borderBottom: '1px solid var(--color-border)',
                            cursor: 'pointer',
                            background: checked ? 'var(--color-primary-soft)' : '#fff',
                          }}
                        >
                          <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <input type="checkbox" checked={checked} onChange={() => toggleCreateMember(u.id)} />
                            <span>
                              <strong style={{ fontSize: 13 }}>{u.fullName}</strong>{' '}
                              <span style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>({u.email})</span>
                            </span>
                          </span>
                          <RoleBadge role={u.role} />
                        </label>
                      );
                    })}
                  </div>
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => { setCreateError(''); setShowCreate(false); }}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={createMutation.isPending}>
                  {createMutation.isPending ? 'Creating...' : 'Create Team'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Team Modal */}
      {showEdit && activeTeam && (
        <div className="modal-backdrop" onClick={() => { setEditError(''); setShowEdit(false); }}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="card-title">Edit Team</h3>
              <button className="btn btn-ghost btn-sm" onClick={() => { setEditError(''); setShowEdit(false); }}><X size={16} /></button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setEditError('');
                updateMutation.mutate({
                  id: activeTeam.id,
                  payload: {
                    name: editForm.name.trim(),
                    description: editForm.description.trim() || null,
                    leadId: editForm.leadId ? Number(editForm.leadId) : null,
                  },
                });
              }}
            >
              <div className="modal-body">
                <ErrorAlert message={editError} />
                <div className="form-group">
                  <label className="form-label">Team Name</label>
                  <input className="input" required value={editForm.name} onChange={(e) => setEditForm({ ...editForm, name: e.target.value })} />
                </div>
                <div className="form-group">
                  <label className="form-label">Description</label>
                  <textarea className="textarea" value={editForm.description} onChange={(e) => setEditForm({ ...editForm, description: e.target.value })} />
                </div>
                <div className="form-group">
                  <label className="form-label">Team Lead</label>
                  <select className="select" value={editForm.leadId} onChange={(e) => setEditForm({ ...editForm, leadId: e.target.value })}>
                    <option value="">None</option>
                    {(usersQuery.data?.content || []).map((u) => (
                      <option key={u.id} value={u.id}>{u.fullName} ({u.role})</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => { setEditError(''); setShowEdit(false); }}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={updateMutation.isPending}>Save Changes</button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirmDelete}
        title="Delete Team"
        message={`Delete "${activeTeam?.name}"? The users themselves will NOT be deleted — only the team group.`}
        confirmLabel="Delete Team"
        loading={deleteMutation.isPending}
        onCancel={() => setConfirmDelete(false)}
        onConfirm={() => deleteMutation.mutate(activeTeam.id)}
      />

      <ConfirmDialog
        open={Boolean(confirmRemoveMember)}
        title="Remove Team Member"
        message={`Remove ${confirmRemoveMember?.name} from this team?`}
        confirmLabel="Remove"
        loading={removeMemberMutation.isPending}
        onCancel={() => setConfirmRemoveMember(null)}
        onConfirm={() => removeMemberMutation.mutate({ teamId: confirmRemoveMember.teamId, userId: confirmRemoveMember.userId })}
      />
    </div>
  );
}
