import { useState } from 'react';
import { Link, useParams } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Trash2, UserPlus } from 'lucide-react';
import { projectsApi, usersApi } from '../api/services';
import { useAuth } from '../auth/AuthContext';
import { extractErrorMessage } from '../api/axiosInstance';
import { RoleBadge } from '../components/Badges';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { ErrorAlert, LoadingState, SuccessAlert } from '../components/UI';
import { formatDate } from '../utils/format';

export function ProjectMembersPage() {
  const { projectId } = useParams({ strict: false });
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const [selectedUserId, setSelectedUserId] = useState('');
  const [projectRole, setProjectRole] = useState('MEMBER');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [confirmRemove, setConfirmRemove] = useState(null);

  const projectQuery = useQuery({ queryKey: ['projects', projectId], queryFn: () => projectsApi.get(projectId) });
  const membersQuery = useQuery({ queryKey: ['projects', projectId, 'members'], queryFn: () => projectsApi.members(projectId) });
  const canManage =
    user?.role === 'ADMIN' ||
    (user?.role === 'PROJECT_MANAGER' && projectQuery.data?.managerId === user?.id);

  const usersQuery = useQuery({
    queryKey: ['users', 'active-picklist'],
    queryFn: () => usersApi.list({ active: true, size: 100 }),
    enabled: canManage,
  });

  const addMutation = useMutation({
    mutationFn: (payload) => projectsApi.addMember(projectId, payload),
    onSuccess: () => {
      setSelectedUserId('');
      setSuccess('Member added to project.');
      setError('');
      queryClient.invalidateQueries({ queryKey: ['projects', projectId] });
      queryClient.invalidateQueries({ queryKey: ['projects', projectId, 'members'] });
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

  const existingIds = new Set((membersQuery.data || []).map((m) => m.userId));
  const availableUsers = (usersQuery.data?.content || []).filter((u) => !existingIds.has(u.id));

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Project Members</h1>
          <p className="page-subtitle">{projectQuery.data?.name} ({projectQuery.data?.projectCode})</p>
        </div>
        <Link to="/projects/$projectId" params={{ projectId }} className="btn btn-secondary">
          Back to Project
        </Link>
      </div>

      <ErrorAlert message={error} />
      <SuccessAlert message={success} />

      {canManage && (
        <div className="card" style={{ marginBottom: 20 }}>
          <div className="card-header"><h2 className="card-title">Add Member</h2></div>
          <div className="card-body">
            <form
              style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'flex-end' }}
              onSubmit={(e) => {
                e.preventDefault();
                if (!selectedUserId) return;
                addMutation.mutate({ userId: Number(selectedUserId), projectRole });
              }}
            >
              <div style={{ flex: 2, minWidth: 240 }}>
                <label className="form-label" style={{ display: 'block', marginBottom: 6 }}>Select User</label>
                <select className="select" required value={selectedUserId} onChange={(e) => setSelectedUserId(e.target.value)}>
                  <option value="">Choose an active user...</option>
                  {availableUsers.map((u) => (
                    <option key={u.id} value={u.id}>{u.fullName} — {u.email} ({u.role})</option>
                  ))}
                </select>
              </div>
              <div style={{ flex: 1, minWidth: 160 }}>
                <label className="form-label" style={{ display: 'block', marginBottom: 6 }}>Project Role</label>
                <select className="select" value={projectRole} onChange={(e) => setProjectRole(e.target.value)}>
                  <option value="MEMBER">Member</option>
                  <option value="LEAD">Lead</option>
                </select>
              </div>
              <button type="submit" className="btn btn-primary" disabled={addMutation.isPending || !selectedUserId}>
                <UserPlus size={15} /> Add Member
              </button>
            </form>
          </div>
        </div>
      )}

      <div className="card">
        <div className="card-header">
          <h2 className="card-title">Assigned Team ({membersQuery.data?.length || 0})</h2>
        </div>
        <div className="table-wrapper">
          <table className="data-table">
            <thead>
              <tr>
                <th>Member</th>
                <th>System Role</th>
                <th>Project Role</th>
                <th>Joined</th>
                {canManage && <th>Action</th>}
              </tr>
            </thead>
            <tbody>
              {(membersQuery.data || []).map((m) => (
                <tr key={m.id}>
                  <td>
                    <div style={{ fontWeight: 600 }}>{m.fullName}</div>
                    <div style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>{m.email}</div>
                  </td>
                  <td><RoleBadge role={m.systemRole} /></td>
                  <td><span className="badge badge-primary">{m.projectRole}</span></td>
                  <td>{formatDate(m.joinedAt)}</td>
                  {canManage && (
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
                  <td colSpan={canManage ? 5 : 4} style={{ textAlign: 'center', padding: 28, color: 'var(--color-text-muted)' }}>
                    No members added to this project yet.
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
