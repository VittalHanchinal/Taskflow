import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, X } from 'lucide-react';
import { usersApi } from '../api/services';
import { extractErrorMessage } from '../api/axiosInstance';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { ErrorAlert, LoadingState, Pagination, SuccessAlert } from '../components/UI';
import { formatDate } from '../utils/format';

export function UserManagementPage() {
  const queryClient = useQueryClient();
  const [page, setPage] = useState(0);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [activeFilter, setActiveFilter] = useState('');
  const [error, setError] = useState('');
  const [createError, setCreateError] = useState('');
  const [success, setSuccess] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [confirmToggle, setConfirmToggle] = useState(null);

  const [newUser, setNewUser] = useState({
    firstName: '', lastName: '', email: '', password: '', role: 'EMPLOYEE', jobTitle: '', phone: '',
  });

  const usersQuery = useQuery({
    queryKey: ['users', 'list', page, search, roleFilter, activeFilter],
    queryFn: () =>
      usersApi.list({
        page,
        size: 10,
        search: search || undefined,
        role: roleFilter || undefined,
        active: activeFilter === '' ? undefined : activeFilter === 'true',
      }),
  });

  const createMutation = useMutation({
    mutationFn: usersApi.create,
    onSuccess: () => {
      setShowCreate(false);
      setCreateError('');
      setNewUser({ firstName: '', lastName: '', email: '', password: '', role: 'EMPLOYEE', jobTitle: '', phone: '' });
      setSuccess('User created successfully.');
      setError('');
      queryClient.invalidateQueries({ queryKey: ['users'] });
    },
    onError: (err) => setCreateError(extractErrorMessage(err)),
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, active }) => usersApi.updateStatus(id, active),
    onSuccess: (_, vars) => {
      setConfirmToggle(null);
      setSuccess(`User ${vars.active ? 'activated' : 'deactivated'} successfully.`);
      setError('');
      queryClient.invalidateQueries({ queryKey: ['users'] });
    },
    onError: (err) => {
      setConfirmToggle(null);
      setError(extractErrorMessage(err));
    },
  });

  const roleMutation = useMutation({
    mutationFn: ({ id, role }) => usersApi.updateRole(id, role),
    onSuccess: () => {
      setSuccess('User role updated. Their active tokens have been revoked.');
      setError('');
      queryClient.invalidateQueries({ queryKey: ['users'] });
    },
    onError: (err) => setError(extractErrorMessage(err)),
  });

  const data = usersQuery.data;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">User Management</h1>
          <p className="page-subtitle">Create accounts, assign roles, and control user activation across TaskFlow.</p>
        </div>
        <button className="btn btn-primary" onClick={() => { setCreateError(''); setShowCreate(true); }}>
          <Plus size={15} /> Create User
        </button>
      </div>

      <ErrorAlert message={error} />
      <SuccessAlert message={success} />

      <div className="card">
        <div className="card-body" style={{ paddingBottom: 0 }}>
          <div className="toolbar">
            <input
              className="input"
              placeholder="Search name or email..."
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(0); }}
            />
            <select className="select" value={roleFilter} onChange={(e) => { setRoleFilter(e.target.value); setPage(0); }}>
              <option value="">All Roles</option>
              <option value="ADMIN">Admin</option>
              <option value="PROJECT_MANAGER">Project Manager</option>
              <option value="EMPLOYEE">Employee</option>
            </select>
            <select className="select" value={activeFilter} onChange={(e) => { setActiveFilter(e.target.value); setPage(0); }}>
              <option value="">All Statuses</option>
              <option value="true">Active</option>
              <option value="false">Inactive</option>
            </select>
          </div>
        </div>

        {usersQuery.isLoading ? (
          <LoadingState label="Loading users..." />
        ) : (
          <>
            <div className="table-wrapper">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>User</th>
                    <th>Job Title</th>
                    <th>Role</th>
                    <th>Status</th>
                    <th>Created</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {(data?.content || []).map((u) => (
                    <tr key={u.id}>
                      <td>
                        <div style={{ fontWeight: 600 }}>{u.fullName}</div>
                        <div style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>{u.email}</div>
                      </td>
                      <td>{u.jobTitle || '—'}</td>
                      <td>
                        <select
                          className="select"
                          style={{ padding: '4px 8px', minWidth: 140 }}
                          value={u.role}
                          onChange={(e) => roleMutation.mutate({ id: u.id, role: e.target.value })}
                        >
                          <option value="ADMIN">ADMIN</option>
                          <option value="PROJECT_MANAGER">PROJECT_MANAGER</option>
                          <option value="EMPLOYEE">EMPLOYEE</option>
                        </select>
                      </td>
                      <td>
                        <span className={`badge ${u.active ? 'badge-success' : 'badge-danger'}`}>
                          {u.active ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      <td>{formatDate(u.createdAt)}</td>
                      <td>
                        <button
                          className={`btn btn-sm ${u.active ? 'btn-secondary' : 'btn-success'}`}
                          onClick={() => setConfirmToggle({ id: u.id, name: u.fullName, targetActive: !u.active })}
                        >
                          {u.active ? 'Deactivate' : 'Activate'}
                        </button>
                      </td>
                    </tr>
                  ))}
                  {!data?.content?.length && (
                    <tr>
                      <td colSpan={6} style={{ textAlign: 'center', color: 'var(--color-text-muted)', padding: 32 }}>
                        No users match your filters.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <Pagination
              page={data?.page || 0}
              totalPages={data?.totalPages || 0}
              totalElements={data?.totalElements || 0}
              size={data?.size || 10}
              onPageChange={setPage}
            />
          </>
        )}
      </div>

      {showCreate && (
        <div className="modal-backdrop" onClick={() => { setCreateError(''); setShowCreate(false); }}>
          <div className="modal-card" style={{ maxWidth: 540 }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="card-title">Create New User</h3>
              <button className="btn btn-ghost btn-sm" onClick={() => { setCreateError(''); setShowCreate(false); }}><X size={16} /></button>
            </div>
            <form onSubmit={(e) => { e.preventDefault(); setCreateError(''); createMutation.mutate(newUser); }}>
              <div className="modal-body">
                <ErrorAlert message={createError} />
                <div className="grid-2">
                  <div className="form-group">
                    <label className="form-label">First Name</label>
                    <input className="input" required value={newUser.firstName} onChange={(e) => setNewUser({ ...newUser, firstName: e.target.value })} />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Last Name</label>
                    <input className="input" required value={newUser.lastName} onChange={(e) => setNewUser({ ...newUser, lastName: e.target.value })} />
                  </div>
                </div>
                <div className="form-group">
                  <label className="form-label">Email</label>
                  <input className="input" type="email" required value={newUser.email} onChange={(e) => setNewUser({ ...newUser, email: e.target.value })} />
                </div>
                <div className="grid-2">
                  <div className="form-group">
                    <label className="form-label">Temporary Password</label>
                    <input className="input" type="password" required minLength={8} value={newUser.password} onChange={(e) => setNewUser({ ...newUser, password: e.target.value })} />
                    <span className="form-hint">Upper, lower, number, symbol (8+ chars)</span>
                  </div>
                  <div className="form-group">
                    <label className="form-label">Role</label>
                    <select className="select" value={newUser.role} onChange={(e) => setNewUser({ ...newUser, role: e.target.value })}>
                      <option value="EMPLOYEE">Employee</option>
                      <option value="PROJECT_MANAGER">Project Manager</option>
                      <option value="ADMIN">Admin</option>
                    </select>
                  </div>
                </div>
                <div className="form-group">
                  <label className="form-label">Job Title</label>
                  <input className="input" value={newUser.jobTitle} onChange={(e) => setNewUser({ ...newUser, jobTitle: e.target.value })} />
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => { setCreateError(''); setShowCreate(false); }}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={createMutation.isPending}>
                  {createMutation.isPending ? 'Creating...' : 'Create User'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmToggle)}
        title={confirmToggle?.targetActive ? 'Activate User' : 'Deactivate User'}
        message={
          confirmToggle?.targetActive
            ? `Allow ${confirmToggle?.name} to sign in again?`
            : `Deactivate ${confirmToggle?.name}? Their active sessions will be immediately revoked.`
        }
        confirmLabel={confirmToggle?.targetActive ? 'Activate' : 'Deactivate'}
        variant={confirmToggle?.targetActive ? 'primary' : 'danger'}
        loading={statusMutation.isPending}
        onCancel={() => setConfirmToggle(null)}
        onConfirm={() => statusMutation.mutate({ id: confirmToggle.id, active: confirmToggle.targetActive })}
      />
    </div>
  );
}
