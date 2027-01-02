import { Select } from '../components/CustomSelect';
import { useState } from 'react';
import { Link } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Edit2, FolderKanban, FolderPlus, GitFork, Plus, Search, Trash2, UserPlus, Users, X } from 'lucide-react';
import { projectsApi, teamsApi, usersApi } from '../api/services';
import { useAuth } from '../auth/AuthContext';
import { extractErrorMessage } from '../api/axiosInstance';
import { ProjectStatusBadge, RoleBadge } from '../components/Badges';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { EmptyState, ErrorAlert, LoadingState, SuccessAlert } from '../components/UI';
import { formatDate, getInitials } from '../utils/format';
import { guessTeamRoleFromJobTitle, ROLE_META, TEAM_ROLES } from '../utils/teamRoles';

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
  const [activeTab, setActiveTab] = useState('members');
  const [error, setError] = useState('');
  const [createError, setCreateError] = useState('');
  const [editError, setEditError] = useState('');
  const [success, setSuccess] = useState('');

  const [showCreate, setShowCreate] = useState(false);
  const [createForm, setCreateForm] = useState({ name: '', description: '', leadId: '', memberIds: [] });

  const [showEdit, setShowEdit] = useState(false);
  const [editForm, setEditForm] = useState({ name: '', description: '', leadId: '' });

  const [addMemberUserId, setAddMemberUserId] = useState('');
  const [addMemberRole, setAddMemberRole] = useState('DEVELOPER');
  const [filterDesignation, setFilterDesignation] = useState('');
  const [filterByRole, setFilterByRole] = useState(false);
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
    queryKey: ['projects', 'picklist'],
    queryFn: () => projectsApi.list({ page: 0, size: 100 }),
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
    mutationFn: ({ teamId, userId, teamRole }) => teamsApi.addMember(teamId, userId, teamRole),
    onSuccess: () => {
      setAddMemberUserId('');
      setAddMemberRole('DEVELOPER');
      setSuccess('Member added to team.');
      setError('');
      queryClient.invalidateQueries({ queryKey: ['teams'] });
    },
    onError: (err) => setError(extractErrorMessage(err)),
  });

  const updateRoleMutation = useMutation({
    mutationFn: ({ teamId, userId, teamRole }) => teamsApi.updateMemberRole(teamId, userId, teamRole),
    onSuccess: () => {
      setSuccess('Team member role updated.');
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
      setSuccess(`Assigned team to project: ${res.added} member(s) added, ${res.skippedAlreadyMembers} already member(s).`);
      setError('');
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      queryClient.invalidateQueries({ queryKey: ['teams'] });
    },
    onError: (err) => setError(extractErrorMessage(err)),
  });

  const unassignProjectMutation = useMutation({
    mutationFn: ({ teamId, projectId }) => teamsApi.unassignFromProject(teamId, projectId),
    onSuccess: () => {
      setSuccess('Team removed from project.');
      setError('');
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      queryClient.invalidateQueries({ queryKey: ['teams'] });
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
  const availableDesignations = Array.from(
    new Set(availableUsers.map((u) => (u.jobTitle || '').trim()).filter(Boolean))
  ).sort((a, b) => a.localeCompare(b));
  const filteredAvailableUsers = availableUsers.filter((u) => {
    if (filterDesignation && (u.jobTitle || '').trim() !== filterDesignation) return false;
    if (filterByRole && guessTeamRoleFromJobTitle(u.jobTitle) !== addMemberRole) return false;
    return true;
  });

  const handleSelectMember = (userId) => {
    setAddMemberUserId(userId);
    const chosen = availableUsers.find((u) => String(u.id) === String(userId));
    if (chosen && chosen.jobTitle) {
      setAddMemberRole(guessTeamRoleFromJobTitle(chosen.jobTitle));
    }
  };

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

      {teamsQuery.isLoading ? (
        <LoadingState label="Loading teams..." />
      ) : !teams.length ? (
        <div className="card">
          <EmptyState
            title="No teams yet"
            description={canCreate ? 'Create a team like Payments Squad or QA Team to group employees.' : 'You are not assigned to any team yet.'}
            action={canCreate && <button className="btn btn-primary" onClick={() => setShowCreate(true)}><Plus size={15} /> Create Team</button>}
          />
        </div>
      ) : (
        <div className="teams-layout">
          {/* Left Panel: Team Roster */}
          <div className="card teams-roster-card">
            <div className="teams-roster-search">
              <Search size={14} className="teams-search-icon" />
              <input
                className="input"
                style={{ paddingLeft: 32, maxWidth: 'none', width: '100%' }}
                placeholder="Search teams..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <div className="teams-roster-list">
              {teams.map((t) => {
                const selected = t.id === activeTeamId;
                return (
                  <button
                    key={t.id}
                    type="button"
                    className={`team-list-item ${selected ? 'active' : ''}`}
                    onClick={() => { setSelectedTeamId(t.id); setError(''); setSuccess(''); }}
                  >
                    <div className="team-item-monogram">{getInitials(t.name)}</div>
                    <div style={{ flex: 1, minWidth: 0, textAlign: 'left' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                        <span className="team-item-name">{t.name}</span>
                        <span className="team-item-count">{t.memberCount}</span>
                      </div>
                      <div className="team-item-sub">
                        Lead: {t.leadName || 'None'} · {t.projectCount ?? 0} project{t.projectCount === 1 ? '' : 's'}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Panel: Selected Team Workspace */}
          <div className="card teams-workspace-card">
            {teamDetailQuery.isLoading || !activeTeam ? (
              <LoadingState label="Loading team details..." />
            ) : (
              <>
                <div className="teams-workspace-header">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 14, minWidth: 0 }}>
                    <div className="team-hero-monogram">{getInitials(activeTeam.name)}</div>
                    <div style={{ minWidth: 0 }}>
                      <h2 className="teams-workspace-title">{activeTeam.name}</h2>
                      {activeTeam.description && (
                        <p className="teams-workspace-desc">{activeTeam.description}</p>
                      )}
                      <div className="teams-kpi-row">
                        <span className="badge badge-primary"><Users size={11} /> {activeTeam.memberCount} members</span>
                        <span className="badge badge-info"><FolderKanban size={11} /> {activeTeam.assignedProjects?.length || 0} projects</span>
                        <span className="badge badge-neutral">Lead: {activeTeam.leadName || 'Not assigned'}</span>
                      </div>
                    </div>
                  </div>

                  {(canEdit || canDelete) && (
                    <div className="header-actions" style={{ flexShrink: 0 }}>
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

                {/* Clean 3-Tab Switcher */}
                <div className="teams-tabs">
                  <button
                    type="button"
                    className={`teams-tab ${activeTab === 'members' ? 'active' : ''}`}
                    onClick={() => setActiveTab('members')}
                  >
                    <Users size={15} /> Members ({activeTeam.memberCount})
                  </button>
                  <button
                    type="button"
                    className={`teams-tab ${activeTab === 'hierarchy' ? 'active' : ''}`}
                    onClick={() => setActiveTab('hierarchy')}
                  >
                    <GitFork size={15} /> Hierarchy
                  </button>
                  <button
                    type="button"
                    className={`teams-tab ${activeTab === 'projects' ? 'active' : ''}`}
                    onClick={() => setActiveTab('projects')}
                  >
                    <FolderKanban size={15} /> Projects ({activeTeam.assignedProjects?.length || 0})
                  </button>
                </div>

                <div className="card-body">
                  {/* TAB 1: MEMBERS */}
                  {activeTab === 'members' && (
                    <>
                      {isAdmin && (
                        <form
                          className="teams-inline-form"
                          onSubmit={(e) => {
                            e.preventDefault();
                            if (!addMemberUserId) return;
                            addMemberMutation.mutate({
                              teamId: activeTeam.id,
                              userId: Number(addMemberUserId),
                              teamRole: addMemberRole,
                            });
                          }}
                        >
                          <div style={{ flex: 1.05, minWidth: 165 }}>
                            <label className="form-label" style={{ display: 'block', marginBottom: 6 }}>Filter Designation</label>
                            <Select
                              className="select"
                              value={filterDesignation}
                              onChange={(e) => {
                                const val = e.target.value;
                                setFilterDesignation(val);
                                setAddMemberUserId('');
                                if (val) setAddMemberRole(guessTeamRoleFromJobTitle(val));
                              }}
                            >
                              <option value="">All Designations ({availableUsers.length})</option>
                              {availableDesignations.map((d) => (
                                <option key={d} value={d}>{d}</option>
                              ))}
                            </Select>
                          </div>
                          <div style={{ flex: 1.5, minWidth: 220 }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6, gap: 8 }}>
                              <label className="form-label" style={{ margin: 0 }}>Add Member</label>
                              <label style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11.5, color: 'var(--color-text-muted)', cursor: 'pointer' }}>
                                <input
                                  type="checkbox"
                                  checked={filterByRole}
                                  style={{ accentColor: 'var(--color-primary)' }}
                                  onChange={(e) => {
                                    setFilterByRole(e.target.checked);
                                    setAddMemberUserId('');
                                  }}
                                />
                                Only {ROLE_META[addMemberRole]?.label}
                              </label>
                            </div>
                            <Select className="select" value={addMemberUserId} onChange={(e) => handleSelectMember(e.target.value)}>
                              <option value="">
                                {filterDesignation || filterByRole
                                  ? `Select employee (${filteredAvailableUsers.length})...`
                                  : 'Select or search employee...'}
                              </option>
                              {filteredAvailableUsers.map((u) => (
                                <option key={u.id} value={u.id}>
                                  {u.fullName}{u.jobTitle ? ` — ${u.jobTitle}` : ` (${u.email})`}
                                </option>
                              ))}
                            </Select>
                          </div>
                          <div style={{ flex: 1, minWidth: 155 }}>
                            <label className="form-label" style={{ display: 'block', marginBottom: 6 }}>Team Role</label>
                            <Select
                              className="select"
                              value={addMemberRole}
                              onChange={(e) => {
                                setAddMemberRole(e.target.value);
                                if (filterByRole) setAddMemberUserId('');
                              }}
                            >
                              {TEAM_ROLES.map((r) => (
                                <option key={r.value} value={r.value}>{r.label}</option>
                              ))}
                            </Select>
                          </div>
                          <button type="submit" className="btn btn-primary" disabled={!addMemberUserId || addMemberMutation.isPending}>
                            <UserPlus size={15} /> Add Member
                          </button>
                        </form>
                      )}

                      <div className="table-wrapper">
                        <table className="data-table">
                          <thead>
                            <tr>
                              <th>Member</th>
                              <th>Team Role</th>
                              <th>Joined</th>
                              {isAdmin && <th style={{ textAlign: 'right' }}>Action</th>}
                            </tr>
                          </thead>
                          <tbody>
                            {(activeTeam.members || []).map((m) => (
                              <tr key={m.id}>
                                <td>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: 11 }}>
                                    <div className="avatar" style={{ width: 32, height: 32, fontSize: 11 }}>
                                      {getInitials(m.fullName)}
                                    </div>
                                    <div style={{ minWidth: 0 }}>
                                      <div style={{ fontWeight: 600, display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                                        {m.fullName}
                                        {activeTeam.leadId === m.userId && (
                                          <span className="badge badge-warning" style={{ fontSize: 10 }}>Lead</span>
                                        )}
                                      </div>
                                      <div style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>
                                        {m.jobTitle ? `${m.jobTitle} · ` : ''}{m.email}
                                      </div>
                                    </div>
                                  </div>
                                </td>
                                <td style={{ minWidth: 170 }}>
                                  {isAdmin ? (
                                    <Select
                                      className="select"
                                      style={{ fontSize: 12.5 }}
                                      value={m.teamRole || 'DEVELOPER'}
                                      disabled={updateRoleMutation.isPending}
                                      onChange={(e) =>
                                        updateRoleMutation.mutate({
                                          teamId: activeTeam.id,
                                          userId: m.userId,
                                          teamRole: e.target.value,
                                        })
                                      }
                                    >
                                      {TEAM_ROLES.map((r) => (
                                        <option key={r.value} value={r.value}>{r.label}</option>
                                      ))}
                                    </Select>
                                  ) : (
                                    <span
                                      className="badge"
                                      style={{
                                        background: (ROLE_META[m.teamRole] || ROLE_META.DEVELOPER).bg,
                                        color: (ROLE_META[m.teamRole] || ROLE_META.DEVELOPER).color,
                                      }}
                                    >
                                      {(ROLE_META[m.teamRole] || ROLE_META.DEVELOPER).label}
                                    </span>
                                  )}
                                </td>
                                <td style={{ fontSize: 13, color: 'var(--color-text-secondary)', whiteSpace: 'nowrap' }}>
                                  {formatDate(m.joinedAt)}
                                </td>
                                {isAdmin && (
                                  <td style={{ textAlign: 'right' }}>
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
                                <td colSpan={isAdmin ? 4 : 3} style={{ textAlign: 'center', color: 'var(--color-text-muted)', padding: 32 }}>
                                  No members in this team yet.
                                </td>
                              </tr>
                            )}
                          </tbody>
                        </table>
                      </div>
                    </>
                  )}

                  {/* TAB 2: AGILE HIERARCHY */}
                  {activeTab === 'hierarchy' && (
                    !activeTeam.members?.length ? (
                      <EmptyState title="No members yet" description="Add members in the Members tab to visualize the team hierarchy." />
                    ) : (
                      <div className="hierarchy-canvas">
                        {[
                          { title: 'Management', roles: ['MANAGER'] },
                          { title: 'Product & Scrum', roles: ['PRODUCT_OWNER', 'SCRUM_MASTER'] },
                          { title: 'Leadership', roles: ['TEAM_LEAD'] },
                          { title: 'Delivery & QA', roles: ['DEVELOPER', 'DESIGNER', 'TESTER'] },
                        ]
                          .map((tier) => ({
                            ...tier,
                            group: activeTeam.members.filter((m) => tier.roles.includes(m.teamRole || 'DEVELOPER')),
                          }))
                          .filter((tier) => tier.group.length > 0)
                          .map((tier, idx) => (
                            <div key={tier.title} className="hierarchy-tier-wrap">
                              {idx > 0 && <div className="hierarchy-connector" aria-hidden="true" />}
                              <div className="hierarchy-tier-label">{tier.title}</div>
                              <div className="hierarchy-tier-row">
                                {tier.group.map((m) => {
                                  const meta = ROLE_META[m.teamRole] || ROLE_META.DEVELOPER;
                                  return (
                                    <div key={m.id} className="hierarchy-node" title={m.jobTitle || meta.label}>
                                      <div className="hierarchy-avatar" style={{ background: meta.bg, color: meta.color, borderColor: `${meta.color}33` }}>
                                        {getInitials(m.fullName)}
                                      </div>
                                      <div className="hierarchy-node-info">
                                        <div className="hierarchy-node-name">{m.fullName}</div>
                                        <span className="hierarchy-role-pill" style={{ background: meta.bg, color: meta.color }}>
                                          {meta.label}
                                        </span>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          ))}
                      </div>
                    )
                  )}

                  {/* TAB 3: ASSIGNED PROJECTS */}
                  {activeTab === 'projects' && (
                    <>
                      {canAssignProject && (
                        <div className="teams-inline-form warm">
                          <div style={{ flex: 1, minWidth: 240 }}>
                            <label className="form-label" style={{ display: 'block', marginBottom: 6 }}>
                              Assign Team to a Project
                            </label>
                            <Select className="select" value={assignProjectId} onChange={(e) => setAssignProjectId(e.target.value)}>
                              <option value="">Select project...</option>
                              {(projectsQuery.data?.content || [])
                                .filter((p) => !(activeTeam.assignedProjects || []).some((ap) => ap.projectId === p.id))
                                .map((p) => (
                                  <option key={p.id} value={p.id}>{p.name} ({p.projectCode})</option>
                                ))}
                            </Select>
                          </div>
                          <button
                            className="btn btn-primary"
                            disabled={!assignProjectId || assignProjectMutation.isPending}
                            onClick={() => assignProjectMutation.mutate({ teamId: activeTeam.id, projectId: Number(assignProjectId) })}
                          >
                            <FolderPlus size={15} /> {assignProjectMutation.isPending ? 'Adding...' : 'Assign Project'}
                          </button>
                        </div>
                      )}

                      {!activeTeam.assignedProjects?.length ? (
                        <EmptyState
                          title="No projects assigned"
                          description={canAssignProject ? 'Assign a project above to add this entire team automatically.' : 'No projects are assigned to this team yet.'}
                        />
                      ) : (
                        <div className="teams-projects-grid">
                          {activeTeam.assignedProjects.map((ap) => (
                            <div key={ap.projectId} className="teams-project-card">
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                                <span className="badge badge-neutral">{ap.projectCode}</span>
                                <ProjectStatusBadge status={ap.status} />
                              </div>
                              <Link
                                to="/projects/$projectId"
                                params={{ projectId: String(ap.projectId) }}
                                className="teams-project-title"
                              >
                                {ap.projectName}
                              </Link>
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 'auto', paddingTop: 10 }}>
                                <span style={{ fontSize: 11.5, color: 'var(--color-text-muted)' }}>
                                  Assigned {formatDate(ap.assignedAt)}
                                </span>
                                {canAssignProject && (
                                  <button
                                    type="button"
                                    className="btn btn-ghost btn-sm"
                                    style={{ color: 'var(--color-danger)', padding: '4px 8px' }}
                                    disabled={unassignProjectMutation.isPending}
                                    onClick={() => unassignProjectMutation.mutate({ teamId: activeTeam.id, projectId: ap.projectId })}
                                  >
                                    <X size={13} /> Remove
                                  </button>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </>
                  )}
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
                  <Select className="select" value={createForm.leadId} onChange={(e) => setCreateForm({ ...createForm, leadId: e.target.value })}>
                    <option value="">None</option>
                    {(usersQuery.data?.content || []).map((u) => (
                      <option key={u.id} value={u.id}>{u.fullName} — {u.jobTitle || u.role}</option>
                    ))}
                  </Select>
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
                              <span style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>
                                {u.jobTitle ? `— ${u.jobTitle}` : `(${u.email})`}
                              </span>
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
                  <Select className="select" value={editForm.leadId} onChange={(e) => setEditForm({ ...editForm, leadId: e.target.value })}>
                    <option value="">None</option>
                    {(usersQuery.data?.content || []).map((u) => (
                      <option key={u.id} value={u.id}>{u.fullName} — {u.jobTitle || u.role}</option>
                    ))}
                  </Select>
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
