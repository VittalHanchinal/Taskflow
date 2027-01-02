import { Select } from '../components/CustomSelect';
import { useState } from 'react';
import { Link, useParams } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FolderPlus, Trash2, X } from 'lucide-react';
import { projectsApi, teamsApi } from '../api/services';
import { useAuth } from '../auth/AuthContext';
import { extractErrorMessage } from '../api/axiosInstance';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { ErrorAlert, LoadingState, SuccessAlert } from '../components/UI';
import { formatDate } from '../utils/format';
import { guessTeamRoleFromJobTitle, ROLE_META } from '../utils/teamRoles';

export function ProjectMembersPage() {
  const { projectId } = useParams({ strict: false });
  const { hasPermission } = useAuth();
  const queryClient = useQueryClient();

  const [selectedTeamId, setSelectedTeamId] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [confirmRemove, setConfirmRemove] = useState(null);

  const projectQuery = useQuery({ queryKey: ['projects', projectId], queryFn: () => projectsApi.get(projectId) });
  const membersQuery = useQuery({ queryKey: ['projects', projectId, 'members'], queryFn: () => projectsApi.members(projectId) });

  const canManageMembers = hasPermission('PROJECT_MEMBER_MANAGE');
  const canAssignTeam = hasPermission('TEAM_ASSIGN_PROJECT');

  const assignedTeamsQuery = useQuery({
    queryKey: ['teams', 'by-project', projectId],
    queryFn: () => teamsApi.byProject(projectId),
  });

  const teamsQuery = useQuery({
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
      queryClient.invalidateQueries({ queryKey: ['projects', projectId] });
      queryClient.invalidateQueries({ queryKey: ['projects', projectId, 'members'] });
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

  const removeMutation = useMutation({
    mutationFn: (userId) => projectsApi.removeMember(projectId, userId),
    onSuccess: () => {
      setConfirmRemove(null);
      setSuccess('Member removed from project.');
      setError('');
      queryClient.invalidateQueries({ queryKey: ['projects', projectId] });
      queryClient.invalidateQueries({ queryKey: ['projects', projectId, 'members'] });
    },
    onError: (err) => {
      setConfirmRemove(null);
      setError(extractErrorMessage(err));
    },
  });

  if (projectQuery.isLoading || membersQuery.isLoading) return <LoadingState label="Loading project members..." />;

  const teams = teamsQuery.data || [];
  const assignedTeams = assignedTeamsQuery.data || [];
  const assignedTeamIds = new Set(assignedTeams.map((t) => t.id));
  const availableTeams = teams.filter((t) => !assignedTeamIds.has(t.id));

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Project Team</h1>
          <p className="page-subtitle">{projectQuery.data?.name} ({projectQuery.data?.projectCode})</p>
        </div>
        <Link to="/projects/$projectId" params={{ projectId }} className="btn btn-secondary">
          Back to Project
        </Link>
      </div>

      <ErrorAlert message={error} />
      <SuccessAlert message={success} />

      {assignedTeams.length > 0 && (
        <div className="card" style={{ marginBottom: 20 }}>
          <div className="card-header">
            <h2 className="card-title">Assigned Teams ({assignedTeams.length})</h2>
          </div>
          <div className="card-body" style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
            {assignedTeams.map((t) => (
              <div
                key={t.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  padding: '8px 12px',
                  borderRadius: 10,
                  background: 'var(--color-primary-soft)',
                  border: '1px solid var(--color-primary-border)',
                }}
              >
                <div>
                  <div style={{ fontWeight: 700, fontSize: 13 }}>{t.name}</div>
                  <div style={{ fontSize: 11.5, color: 'var(--color-text-muted)' }}>
                    {t.memberCount} member(s) · Lead: {t.leadName || 'None'}
                  </div>
                </div>
                {canAssignTeam && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    disabled={unassignTeamMutation.isPending}
                    onClick={() => unassignTeamMutation.mutate(t.id)}
                    title="Unassign team from project"
                  >
                    <X size={13} />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {canAssignTeam && (
        <div className="card" style={{ marginBottom: 20 }}>
          <div className="card-header">
            <h2 className="card-title">Assign Team to Project</h2>
          </div>
          <div className="card-body">
            {!teams.length ? (
              <div style={{ color: 'var(--color-text-muted)', fontSize: 13 }}>
                No teams available yet. Create one in <Link to="/teams">Teams</Link> first.
              </div>
            ) : !availableTeams.length ? (
              <div style={{ color: 'var(--color-text-muted)', fontSize: 13 }}>
                All existing teams are already assigned to this project.
              </div>
            ) : (
              <form
                style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'flex-end' }}
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!selectedTeamId) return;
                  assignTeamMutation.mutate(Number(selectedTeamId));
                }}
              >
                <div style={{ flex: 2, minWidth: 260 }}>
                  <label className="form-label" style={{ display: 'block', marginBottom: 6 }}>Select Team</label>
                  <Select className="select" required value={selectedTeamId} onChange={(e) => setSelectedTeamId(e.target.value)}>
                    <option value="">Choose a team...</option>
                    {availableTeams.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name} ({t.memberCount} member(s) · Lead: {t.leadName || 'None'})
                      </option>
                    ))}
                  </Select>
                </div>
                <button type="submit" className="btn btn-primary" disabled={assignTeamMutation.isPending || !selectedTeamId}>
                  <FolderPlus size={15} /> {assignTeamMutation.isPending ? 'Assigning...' : 'Assign Team'}
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      <div className="card">
        <div className="card-header">
          <h2 className="card-title">Assigned Members ({membersQuery.data?.length || 0})</h2>
        </div>
        <div className="table-wrapper">
          <table className="data-table">
            <thead>
              <tr>
                <th>Member</th>
                <th>Designation</th>
                <th>Project Role</th>
                <th>Joined</th>
                {canManageMembers && <th>Action</th>}
              </tr>
            </thead>
            <tbody>
              {(membersQuery.data || []).map((m) => (
                <tr key={m.id}>
                  <td>
                    <div style={{ fontWeight: 600 }}>{m.fullName}</div>
                    <div className="cell-sub">{m.email}</div>
                  </td>
                  <td>
                    {m.jobTitle ? (
                      (() => {
                        const meta = ROLE_META[guessTeamRoleFromJobTitle(m.jobTitle)];
                        return (
                          <span
                            style={{
                              display: 'inline-block',
                              padding: '2px 9px',
                              borderRadius: 999,
                              fontSize: 11.5,
                              fontWeight: 600,
                              background: meta.bg,
                              color: meta.color,
                            }}
                          >
                            {m.jobTitle}
                          </span>
                        );
                      })()
                    ) : '—'}
                  </td>
                  <td><span className="badge badge-primary">{m.projectRole}</span></td>
                  <td>{formatDate(m.joinedAt)}</td>
                  {canManageMembers && (
                    <td>
                      <button
                        className="btn btn-danger btn-sm"
                        onClick={() => setConfirmRemove({ userId: m.userId, name: m.fullName })}
                      >
                        <Trash2 size={14} /> Remove
                      </button>
                    </td>
                  )}
                </tr>
              ))}
              {!membersQuery.data?.length && (
                <tr>
                  <td colSpan={canManageMembers ? 5 : 4} style={{ textAlign: 'center', padding: 28, color: 'var(--color-text-muted)' }}>
                    No team assigned to this project yet. Assign a team above to add its members.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(confirmRemove)}
        title="Remove Member"
        message={`Remove ${confirmRemove?.name} from this project?`}
        confirmLabel="Remove"
        loading={removeMutation.isPending}
        onCancel={() => setConfirmRemove(null)}
        onConfirm={() => removeMutation.mutate(confirmRemove.userId)}
      />
    </div>
  );
}