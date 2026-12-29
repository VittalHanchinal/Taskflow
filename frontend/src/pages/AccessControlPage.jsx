import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, RotateCcw, Save, ShieldCheck, Trash2, UserCheck } from 'lucide-react';
import { accessApi } from '../api/accessApi';
import { usersApi } from '../api/services';
import { extractErrorMessage } from '../api/axiosInstance';
import { useAuth } from '../auth/AuthContext';
import { ErrorAlert, LoadingState, SuccessAlert } from '../components/UI';

// Keeps sidebar menus and their required page/API permissions in sync automatically
const MENU_TO_ACTION = {
  MENU_USERS: 'USER_MANAGE',
  MENU_ACCESS_CONTROL: 'ACCESS_MANAGE',
  MENU_PROJECTS: 'PROJECT_VIEW',
  MENU_KANBAN: 'TASK_VIEW',
  MENU_TEAMS: 'TEAM_VIEW',
};

const ACTION_TO_MENU = Object.fromEntries(
  Object.entries(MENU_TO_ACTION).map(([menu, action]) => [action, menu])
);

export function AccessControlPage() {
  const queryClient = useQueryClient();
  const { refreshAccess } = useAuth();

  const [activeTab, setActiveTab] = useState('matrix');
  const [selectedRoleId, setSelectedRoleId] = useState(null);
  const [checkedIds, setCheckedIds] = useState(new Set());
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [newRole, setNewRole] = useState({ code: '', displayName: '', homeRoute: '/employee/dashboard' });
  const [selectedUserId, setSelectedUserId] = useState('');
  const [overrideReason, setOverrideReason] = useState('');
  const [overrideFilterUserId, setOverrideFilterUserId] = useState('');

  const rolesQuery = useQuery({ queryKey: ['access', 'roles'], queryFn: accessApi.listRoles });
  const permsQuery = useQuery({ queryKey: ['access', 'permissions'], queryFn: accessApi.listPermissions });
  const flagsQuery = useQuery({ queryKey: ['access', 'features'], queryFn: accessApi.listFeatures });
  const usersQuery = useQuery({
    queryKey: ['users', 'dropdown'],
    queryFn: () => usersApi.list({ page: 0, size: 200 }),
  });
  const overridesQuery = useQuery({
    queryKey: ['access', 'overrides', overrideFilterUserId],
    queryFn: () => accessApi.listOverrides(overrideFilterUserId || undefined),
  });
  const selectedUserOverridesQuery = useQuery({
    queryKey: ['access', 'user-overrides', selectedUserId],
    queryFn: () => accessApi.listOverrides(Number(selectedUserId)),
    enabled: Boolean(selectedUserId),
  });
  const selectedUserAccessQuery = useQuery({
    queryKey: ['access', 'user-effective', selectedUserId],
    queryFn: () => accessApi.getUserAccess(Number(selectedUserId)),
    enabled: Boolean(selectedUserId),
  });

  const roles = rolesQuery.data || [];
  const permissions = permsQuery.data || [];
  const flags = flagsQuery.data || [];
  const users = usersQuery.data?.content || [];
  const overrides = overridesQuery.data || [];
  const selectedUserOverrides = selectedUserOverridesQuery.data || [];
  const selectedUserAccess = selectedUserAccessQuery.data || null;

  useEffect(() => {
    if (!selectedRoleId && roles.length > 0) {
      setSelectedRoleId(roles[0].id);
    }
  }, [roles, selectedRoleId]);

  const rolePermsQuery = useQuery({
    queryKey: ['access', 'role-perms', selectedRoleId],
    queryFn: () => accessApi.getRolePermissionIds(selectedRoleId),
    enabled: Boolean(selectedRoleId),
  });

  useEffect(() => {
    if (rolePermsQuery.data) {
      setCheckedIds(new Set(rolePermsQuery.data));
    }
  }, [rolePermsQuery.data]);

  const groupedPermissions = useMemo(() => {
    const groups = {};
    for (const p of permissions) {
      if (!groups[p.module]) groups[p.module] = [];
      groups[p.module].push(p);
    }
    return Object.entries(groups);
  }, [permissions]);

  const overrideByPermId = useMemo(() => {
    const map = {};
    for (const o of selectedUserOverrides) {
      map[o.permissionId] = o;
    }
    return map;
  }, [selectedUserOverrides]);

  const effectiveSet = useMemo(() => {
    const set = new Set();
    if (selectedUserAccess?.permissions) {
      for (const code of selectedUserAccess.permissions) set.add(code);
    }
    if (selectedUserAccess?.menus) {
      for (const m of selectedUserAccess.menus) set.add(m.code);
    }
    return set;
  }, [selectedUserAccess]);

  const switchTab = (tab) => {
    setActiveTab(tab);
    setError('');
    setSuccess('');
  };

  const invalidateUserAccess = async (userId) => {
    queryClient.invalidateQueries({ queryKey: ['access', 'overrides'] });
    queryClient.invalidateQueries({ queryKey: ['access', 'user-overrides', String(userId)] });
    queryClient.invalidateQueries({ queryKey: ['access', 'user-effective', String(userId)] });
    await refreshAccess();
  };

  const savePermsMutation = useMutation({
    mutationFn: () => accessApi.updateRolePermissions(selectedRoleId, Array.from(checkedIds)),
    onSuccess: async () => {
      setError('');
      setSuccess('Role permissions saved! Changes apply immediately.');
      queryClient.invalidateQueries({ queryKey: ['access', 'role-perms', selectedRoleId] });
      queryClient.invalidateQueries({ queryKey: ['access', 'user-effective'] });
      await refreshAccess();
    },
    onError: (err) => {
      setSuccess('');
      setError(extractErrorMessage(err));
    },
  });

  const saveOverrideMutation = useMutation({
    mutationFn: async ({ userId, permissionId, effect, reason }) => {
      const perm = permissions.find((p) => p.id === Number(permissionId));
      await accessApi.saveOverride({
        userId: Number(userId),
        permissionId: Number(permissionId),
        effect,
        reason: reason?.trim() || null,
      });

      // Auto-pair: allowing a MENU also allows its required ACTION;
      // denying a required ACTION also hides its MENU (prevents dead "Go to Dashboard" links)
      const pairedCode =
        effect === 'ALLOW' && perm ? MENU_TO_ACTION[perm.code] :
        effect === 'DENY' && perm ? ACTION_TO_MENU[perm.code] : null;
      if (pairedCode) {
        const pairedPerm = permissions.find((p) => p.code === pairedCode);
        if (pairedPerm) {
          await accessApi.saveOverride({
            userId: Number(userId),
            permissionId: Number(pairedPerm.id),
            effect,
            reason: reason?.trim() || `Auto-paired with ${perm.code}`,
          });
        }
      }
      return { pairedCode };
    },
    onSuccess: async (res, vars) => {
      setError('');
      const extra = res?.pairedCode ? ` (auto-synced ${res.pairedCode})` : '';
      setSuccess(`Updated user access (${vars.effect})${extra}! Changes apply immediately.`);
      await invalidateUserAccess(vars.userId);
    },
    onError: (err) => {
      setSuccess('');
      setError(extractErrorMessage(err));
    },
  });

  const deleteOverrideMutation = useMutation({
    mutationFn: ({ userId, permissionId }) => accessApi.deleteOverride(userId, permissionId),
    onSuccess: async (_, vars) => {
      setError('');
      setSuccess('Override removed. Permission is back to the user\'s normal role.');
      await invalidateUserAccess(vars.userId);
    },
    onError: (err) => {
      setSuccess('');
      setError(extractErrorMessage(err));
    },
  });

  const createRoleMutation = useMutation({
    mutationFn: accessApi.createRole,
    onSuccess: (created) => {
      setError('');
      setSuccess(`Role "${created.code}" created successfully.`);
      setNewRole({ code: '', displayName: '', homeRoute: '/employee/dashboard' });
      queryClient.invalidateQueries({ queryKey: ['access', 'roles'] });
    },
    onError: (err) => {
      setSuccess('');
      setError(extractErrorMessage(err));
    },
  });

  const toggleFlagMutation = useMutation({
    mutationFn: ({ code, enabled }) => accessApi.toggleFeature(code, enabled),
    onSuccess: async (updated) => {
      setError('');
      setSuccess(`${updated.code} turned ${updated.enabled ? 'ON' : 'OFF'}.`);
      queryClient.invalidateQueries({ queryKey: ['access', 'features'] });
      queryClient.invalidateQueries({ queryKey: ['access', 'user-effective'] });
      await refreshAccess();
    },
    onError: (err) => {
      setSuccess('');
      setError(extractErrorMessage(err));
    },
  });

  const toggleCheck = (permId) => {
    const perm = permissions.find((p) => p.id === permId);
    setCheckedIds((prev) => {
      const next = new Set(prev);
      const turningOn = !next.has(permId);
      if (turningOn) {
        next.add(permId);
        // Auto-check required ACTION when enabling a MENU
        const requiredAction = perm ? MENU_TO_ACTION[perm.code] : null;
        if (requiredAction) {
          const actionPerm = permissions.find((p) => p.code === requiredAction);
          if (actionPerm) next.add(actionPerm.id);
        }
      } else {
        next.delete(permId);
        // Auto-uncheck MENU when disabling its required ACTION
        const dependentMenu = perm ? ACTION_TO_MENU[perm.code] : null;
        if (dependentMenu) {
          const menuPerm = permissions.find((p) => p.code === dependentMenu);
          if (menuPerm) next.delete(menuPerm.id);
        }
      }
      return next;
    });
  };

  const selectedRole = roles.find((r) => r.id === selectedRoleId);
  const selectedUser = users.find((u) => String(u.id) === String(selectedUserId));

  if (rolesQuery.isLoading || permsQuery.isLoading) {
    return <LoadingState label="Loading access metadata..." />;
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <ShieldCheck size={20} style={{ color: 'var(--color-primary)' }} />
            Access Control
          </h1>
          <p className="page-subtitle">
            Manage role permissions, inspect or override access for individual users, feature switches, and custom roles.
          </p>
        </div>
      </div>

      {error && <div style={{ marginBottom: 16 }}><ErrorAlert message={error} /></div>}
      {success && <div style={{ marginBottom: 16 }}><SuccessAlert message={success} /></div>}
      {overridesQuery.isError && (
        <div style={{ marginBottom: 16 }}>
          <ErrorAlert message={extractErrorMessage(overridesQuery.error)} />
        </div>
      )}

      {/* Clean aligned tab bar */}
      <div style={{ display: 'flex', gap: 10, marginBottom: 20, flexWrap: 'wrap' }}>
        <button
          className={`btn ${activeTab === 'matrix' ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => switchTab('matrix')}
        >
          Role Permissions
        </button>
        <button
          className={`btn ${activeTab === 'overrides' ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => switchTab('overrides')}
        >
          <UserCheck size={16} />
          User Access (Overrides)
        </button>
        <button
          className={`btn ${activeTab === 'features' ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => switchTab('features')}
        >
          Feature Flags
        </button>
        <button
          className={`btn ${activeTab === 'roles' ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => switchTab('roles')}
        >
          Roles
        </button>
      </div>

      {/* TAB 1: ROLE PERMISSIONS MATRIX */}
      {activeTab === 'matrix' && (
        <div className="card">
          <div className="card-header" style={{ flexWrap: 'wrap' }}>
            <div>
              <div className="card-title">Role Permissions Matrix</div>
              <div className="card-subtitle">
                Pick a role, tick what everyone in that role can do, then click Save Permissions.
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <label htmlFor="role-select" className="form-label" style={{ margin: 0, whiteSpace: 'nowrap' }}>
                  Role:
                </label>
                <select
                  id="role-select"
                  className="select"
                  style={{ width: 250 }}
                  value={selectedRoleId || ''}
                  onChange={(e) => {
                    setSelectedRoleId(Number(e.target.value));
                    setError('');
                    setSuccess('');
                  }}
                >
                  {roles.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.displayName} ({r.code})
                    </option>
                  ))}
                </select>
              </div>

              <button
                className="btn btn-primary"
                disabled={!selectedRoleId || savePermsMutation.isPending}
                onClick={() => savePermsMutation.mutate()}
              >
                <Save size={16} />
                <span>{savePermsMutation.isPending ? 'Saving...' : 'Save Permissions'}</span>
              </button>
            </div>
          </div>

          <div className="card-body">
            {selectedRole?.code === 'ADMIN' && (
              <div
                style={{
                  marginBottom: 18,
                  padding: '10px 14px',
                  borderRadius: 10,
                  background: '#fff7ed',
                  border: '1px solid #fed7aa',
                  color: '#9a3412',
                  fontSize: 13,
                }}
              >
                <code>ACCESS_MANAGE</code> stays locked on <strong>ADMIN</strong> so you can never lock yourself out.
              </div>
            )}

            {rolePermsQuery.isLoading ? (
              <LoadingState label="Loading role checkboxes..." />
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(245px, 1fr))', gap: 12 }}>
                {groupedPermissions.map(([moduleName, items]) => {
                  const activeCount = items.filter((p) => checkedIds.has(p.id)).length;
                  return (
                    <div
                      key={moduleName}
                      style={{
                        border: '1px solid var(--color-border)',
                        borderRadius: 12,
                        background: '#f8fafc',
                        overflow: 'hidden',
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          padding: '11px 16px',
                          background: '#ffffff',
                          borderBottom: '1px solid var(--color-border)',
                        }}
                      >
                        <span style={{ fontWeight: 700, fontSize: 13, letterSpacing: '0.03em' }}>{moduleName}</span>
                        <span
                          style={{
                            fontSize: 11.5,
                            fontWeight: 600,
                            padding: '2px 8px',
                            borderRadius: 999,
                            background: 'var(--color-primary-soft)',
                            color: 'var(--color-primary)',
                          }}
                        >
                          {activeCount}/{items.length}
                        </span>
                      </div>

                      <div style={{ padding: '12px 16px', display: 'flex', flexDirection: 'column', gap: 10 }}>
                        {items.map((p) => {
                          const checked = checkedIds.has(p.id);
                          const locked = selectedRole?.code === 'ADMIN' && p.code === 'ACCESS_MANAGE';
                          return (
                            <label
                              key={p.id}
                              style={{
                                display: 'flex',
                                alignItems: 'flex-start',
                                gap: 10,
                                cursor: locked ? 'not-allowed' : 'pointer',
                                opacity: locked ? 0.75 : 1,
                              }}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                disabled={locked}
                                onChange={() => toggleCheck(p.id)}
                                style={{ marginTop: 3, width: 16, height: 16, accentColor: 'var(--color-primary)', flexShrink: 0 }}
                              />
                              <span style={{ display: 'flex', flexDirection: 'column', lineHeight: 1.3 }}>
                                <span style={{ fontWeight: 600, fontSize: 13.5, color: 'var(--color-text)' }}>
                                  {p.label}
                                </span>
                                <span style={{ fontFamily: 'Consolas, monospace', fontSize: 11.5, color: 'var(--color-text-muted)' }}>
                                  {p.code}
                                </span>
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: VIEW & OVERRIDE ACCESS FOR ONE PARTICULAR USER */}
      {activeTab === 'overrides' && (
        <div style={{ display: 'grid', gap: 20 }}>
          {/* Picker card */}
          <div className="card">
            <div className="card-header" style={{ flexWrap: 'wrap' }}>
              <div>
                <div className="card-title">Inspect &amp; Customize Access for One User</div>
                <div className="card-subtitle">
                  Pick a user to immediately see every permission they currently have — then Allow, Deny, or Reset any item.
                </div>
              </div>
            </div>
            <div className="card-body">
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 14, alignItems: 'end' }}>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label htmlFor="override-user" className="form-label">Select User</label>
                  <select
                    id="override-user"
                    className="select"
                    value={selectedUserId}
                    onChange={(e) => {
                      setSelectedUserId(e.target.value);
                      setError('');
                      setSuccess('');
                    }}
                  >
                    <option value="">-- Choose a user to inspect their access --</option>
                    {users.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.fullName} ({u.role}) — {u.email}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label htmlFor="override-reason" className="form-label">Reason (optional, saved when clicking Allow/Deny)</label>
                  <input
                    id="override-reason"
                    className="input"
                    placeholder="e.g. Covering manager leave"
                    value={overrideReason}
                    onChange={(e) => setOverrideReason(e.target.value)}
                  />
                </div>
              </div>

              {selectedUser && (
                <div style={{ marginTop: 20 }}>
                  {selectedUserAccessQuery.isError && (
                    <div style={{ marginBottom: 14 }}>
                      <ErrorAlert message={extractErrorMessage(selectedUserAccessQuery.error)} />
                    </div>
                  )}

                  {selectedUserAccessQuery.isLoading || selectedUserOverridesQuery.isLoading ? (
                    <LoadingState label={`Loading live access for ${selectedUser.fullName}...`} />
                  ) : (
                    <>
                      <div
                        style={{
                          display: 'flex',
                          flexWrap: 'wrap',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 12,
                          padding: '12px 16px',
                          marginBottom: 16,
                          borderRadius: 10,
                          background: '#f8fafc',
                          border: '1px solid var(--color-border)',
                        }}
                      >
                        <div>
                          <div style={{ fontWeight: 700, fontSize: 15 }}>
                            {selectedUser.fullName}{' '}
                            <span style={{ fontWeight: 400, color: 'var(--color-text-muted)', fontSize: 13 }}>
                              ({selectedUser.email})
                            </span>
                          </div>
                          <div style={{ fontSize: 12.5, color: 'var(--color-text-secondary)', marginTop: 2 }}>
                            Base Role: <code>{selectedUserAccess?.role || selectedUser.role}</code>
                            {' • '}
                            Active Permissions: <strong>{effectiveSet.size}</strong>
                            {' • '}
                            Special Overrides: <strong>{selectedUserOverrides.length}</strong>
                          </div>
                        </div>

                        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', fontSize: 11.5, fontWeight: 700 }}>
                          <span style={{ padding: '3px 9px', borderRadius: 999, background: '#dcfce7', color: '#166534' }}>ALLOW (Override)</span>
                          <span style={{ padding: '3px 9px', borderRadius: 999, background: '#fee2e2', color: '#b91c1c' }}>DENY (Override)</span>
                          <span style={{ padding: '3px 9px', borderRadius: 999, background: '#dbeafe', color: '#1d4ed8' }}>ROLE (Default)</span>
                          <span style={{ padding: '3px 9px', borderRadius: 999, background: '#f1f5f9', color: '#64748b' }}>OFF</span>
                        </div>
                      </div>

                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: 12 }}>
                        {groupedPermissions.map(([moduleName, items]) => (
                          <div
                            key={moduleName}
                            style={{
                              border: '1px solid var(--color-border)',
                              borderRadius: 12,
                              background: '#ffffff',
                              overflow: 'hidden',
                            }}
                          >
                            <div
                              style={{
                                padding: '10px 14px',
                                background: '#f8fafc',
                                borderBottom: '1px solid var(--color-border)',
                                fontWeight: 700,
                                fontSize: 12.5,
                                letterSpacing: '0.03em',
                              }}
                            >
                              {moduleName}
                            </div>
                            <div style={{ display: 'flex', flexDirection: 'column' }}>
                              {items.map((p, idx) => {
                                const override = overrideByPermId[p.id];
                                const hasEffective = effectiveSet.has(p.code);
                                let badgeText = 'OFF';
                                let badgeBg = '#f1f5f9';
                                let badgeColor = '#64748b';
                                if (override?.effect === 'ALLOW') {
                                  badgeText = 'ALLOW';
                                  badgeBg = '#dcfce7';
                                  badgeColor = '#166534';
                                } else if (override?.effect === 'DENY') {
                                  badgeText = 'DENY';
                                  badgeBg = '#fee2e2';
                                  badgeColor = '#b91c1c';
                                } else if (hasEffective) {
                                  badgeText = 'ROLE';
                                  badgeBg = '#dbeafe';
                                  badgeColor = '#1d4ed8';
                                }

                                return (
                                  <div
                                    key={p.id}
                                    style={{
                                      display: 'flex',
                                      flexWrap: 'wrap',
                                      alignItems: 'center',
                                      justifyContent: 'space-between',
                                      gap: 10,
                                      padding: '10px 14px',
                                      borderTop: idx === 0 ? 'none' : '1px solid var(--color-border)',
                                    }}
                                  >
                                    <div style={{ minWidth: 0 }}>
                                      <div style={{ fontWeight: 600, fontSize: 13, color: 'var(--color-text)' }}>{p.label}</div>
                                      <div style={{ fontFamily: 'Consolas, monospace', fontSize: 11, color: 'var(--color-text-muted)' }}>{p.code}</div>
                                    </div>

                                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                                      <span
                                        style={{
                                          padding: '2px 8px',
                                          borderRadius: 999,
                                          fontSize: 10.5,
                                          fontWeight: 700,
                                          background: badgeBg,
                                          color: badgeColor,
                                          minWidth: 50,
                                          textAlign: 'center',
                                        }}
                                      >
                                        {badgeText}
                                      </span>
                                      <button
                                        className={`btn btn-sm ${override?.effect === 'ALLOW' ? 'btn-success' : 'btn-secondary'}`}
                                        style={{ padding: '4px 8px', fontSize: 11.5 }}
                                        disabled={saveOverrideMutation.isPending}
                                        onClick={() =>
                                          saveOverrideMutation.mutate({
                                            userId: selectedUser.id,
                                            permissionId: p.id,
                                            effect: 'ALLOW',
                                            reason: overrideReason,
                                          })
                                        }
                                      >
                                        Allow
                                      </button>
                                      <button
                                        className={`btn btn-sm ${override?.effect === 'DENY' ? 'btn-danger' : 'btn-secondary'}`}
                                        style={{ padding: '4px 8px', fontSize: 11.5 }}
                                        disabled={saveOverrideMutation.isPending}
                                        onClick={() =>
                                          saveOverrideMutation.mutate({
                                            userId: selectedUser.id,
                                            permissionId: p.id,
                                            effect: 'DENY',
                                            reason: overrideReason,
                                          })
                                        }
                                      >
                                        Deny
                                      </button>
                                      {override && (
                                        <button
                                          className="btn btn-ghost btn-sm"
                                          style={{ padding: '4px 6px' }}
                                          title="Reset to role default"
                                          aria-label={`Reset ${p.label} to role default`}
                                          disabled={deleteOverrideMutation.isPending}
                                          onClick={() =>
                                            deleteOverrideMutation.mutate({
                                              userId: selectedUser.id,
                                              permissionId: p.id,
                                            })
                                          }
                                        >
                                          <RotateCcw size={13} />
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* All active overrides table */}
          <div className="card">
            <div className="card-header" style={{ flexWrap: 'wrap' }}>
              <div>
                <div className="card-title">All Active User Exceptions ({overrides.length})</div>
                <div className="card-subtitle">Every special ALLOW / DENY rule saved in MySQL right now.</div>
              </div>
              <select
                aria-label="Filter exceptions by user"
                className="select"
                style={{ width: 240 }}
                value={overrideFilterUserId}
                onChange={(e) => setOverrideFilterUserId(e.target.value)}
              >
                <option value="">All Users</option>
                {users.map((u) => (
                  <option key={u.id} value={u.id}>{u.fullName}</option>
                ))}
              </select>
            </div>

            <div className="card-body" style={{ padding: 0 }}>
              {overridesQuery.isLoading ? (
                <div style={{ padding: 22 }}><LoadingState label="Loading user exceptions..." /></div>
              ) : overrides.length === 0 ? (
                <div style={{ padding: 28, textAlign: 'center', color: 'var(--color-text-muted)', fontSize: 13.5 }}>
                  No user-specific exceptions found. Pick a user above and click <strong>Allow</strong> or <strong>Deny</strong>.
                </div>
              ) : (
                <div className="table-wrapper">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th scope="col">User</th>
                        <th scope="col">Normal Role</th>
                        <th scope="col">Permission</th>
                        <th scope="col">Effect</th>
                        <th scope="col">Reason</th>
                        <th scope="col" style={{ textAlign: 'right' }}>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {overrides.map((o) => (
                        <tr key={o.id}>
                          <td>
                            <div style={{ fontWeight: 600 }}>{o.userName}</div>
                            <div style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>{o.userEmail}</div>
                          </td>
                          <td><code>{o.userRole}</code></td>
                          <td>
                            <div style={{ fontWeight: 500 }}>{o.permissionLabel}</div>
                            <div style={{ fontSize: 11.5, color: 'var(--color-text-muted)' }}><code>{o.permissionCode}</code></div>
                          </td>
                          <td>
                            <span
                              style={{
                                display: 'inline-block',
                                padding: '3px 10px',
                                borderRadius: 999,
                                fontSize: 11.5,
                                fontWeight: 700,
                                background: o.effect === 'ALLOW' ? '#dcfce7' : '#fee2e2',
                                color: o.effect === 'ALLOW' ? '#166534' : '#b91c1c',
                              }}
                            >
                              {o.effect}
                            </span>
                          </td>
                          <td style={{ color: 'var(--color-text-secondary)', fontSize: 13 }}>
                            {o.reason || '—'}
                          </td>
                          <td style={{ textAlign: 'right' }}>
                            <button
                              className="btn btn-danger btn-sm"
                              disabled={deleteOverrideMutation.isPending}
                              onClick={() =>
                                deleteOverrideMutation.mutate({ userId: o.userId, permissionId: o.permissionId })
                              }
                            >
                              <Trash2 size={14} />
                              Remove
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: FEATURE FLAGS */}
      {activeTab === 'features' && (
        <div className="card">
          <div className="card-header">
            <div>
              <div className="card-title">Feature Flags (Whole App)</div>
              <div className="card-subtitle">Turn an entire module ON or OFF for every user instantly.</div>
            </div>
          </div>
          <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {flags.map((flag) => (
              <div
                key={flag.code}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 16,
                  padding: '16px 18px',
                  border: '1px solid var(--color-border)',
                  borderRadius: 12,
                  background: '#f8fafc',
                }}
              >
                <div>
                  <div style={{ fontWeight: 700, fontFamily: 'Consolas, monospace', fontSize: 13.5 }}>{flag.code}</div>
                  <div style={{ fontSize: 13, color: 'var(--color-text-muted)', marginTop: 2 }}>{flag.description}</div>
                </div>
                <button
                  className={`btn ${flag.enabled ? 'btn-success' : 'btn-secondary'}`}
                  style={{ minWidth: 82 }}
                  disabled={toggleFlagMutation.isPending}
                  onClick={() => toggleFlagMutation.mutate({ code: flag.code, enabled: !flag.enabled })}
                >
                  {flag.enabled ? 'ON' : 'OFF'}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 4: ROLES */}
      {activeTab === 'roles' && (
        <div style={{ display: 'grid', gap: 20 }}>
          <div className="card">
            <div className="card-header">
              <div>
                <div className="card-title">Create Custom Role</div>
                <div className="card-subtitle">Add a new role (e.g. <code>QA_LEAD</code>) and then assign its permissions in the Matrix tab.</div>
              </div>
            </div>
            <div className="card-body">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  createRoleMutation.mutate(newRole);
                }}
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
                  gap: 14,
                  alignItems: 'end',
                }}
              >
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label htmlFor="new-role-code" className="form-label">Role Code</label>
                  <input
                    id="new-role-code"
                    className="input"
                    placeholder="QA_LEAD"
                    value={newRole.code}
                    onChange={(e) => setNewRole({ ...newRole, code: e.target.value.toUpperCase() })}
                    required
                  />
                </div>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label htmlFor="new-role-name" className="form-label">Display Name</label>
                  <input
                    id="new-role-name"
                    className="input"
                    placeholder="QA Lead"
                    value={newRole.displayName}
                    onChange={(e) => setNewRole({ ...newRole, displayName: e.target.value })}
                    required
                  />
                </div>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label htmlFor="new-role-home" className="form-label">Home Route</label>
                  <input
                    id="new-role-home"
                    className="input"
                    placeholder="/employee/dashboard"
                    value={newRole.homeRoute}
                    onChange={(e) => setNewRole({ ...newRole, homeRoute: e.target.value })}
                  />
                </div>
                <button
                  type="submit"
                  className="btn btn-primary"
                  style={{ height: 34, justifySelf: 'start', paddingLeft: 16, paddingRight: 16 }}
                  disabled={createRoleMutation.isPending}
                >
                  <Plus size={16} />
                  <span>Create Role</span>
                </button>
              </form>
            </div>
          </div>

          <div className="card">
            <div className="card-header">
              <div className="card-title">All Roles</div>
            </div>
            <div className="card-body" style={{ padding: 0 }}>
              <div className="table-wrapper">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th scope="col">Code</th>
                      <th scope="col">Display Name</th>
                      <th scope="col">Home Route</th>
                      <th scope="col">Type</th>
                    </tr>
                  </thead>
                  <tbody>
                    {roles.map((r) => (
                      <tr key={r.id}>
                        <td><code>{r.code}</code></td>
                        <td style={{ fontWeight: 600 }}>{r.displayName}</td>
                        <td>{r.homeRoute}</td>
                        <td>
                          <span
                            style={{
                              display: 'inline-block',
                              padding: '3px 10px',
                              borderRadius: 999,
                              fontSize: 11.5,
                              fontWeight: 600,
                              background: r.systemRole ? '#fff7ed' : '#f1f5f9',
                              color: r.systemRole ? '#c2410c' : '#475569',
                            }}
                          >
                            {r.systemRole ? 'System (Protected)' : 'Custom'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
