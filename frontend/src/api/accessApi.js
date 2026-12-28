import { api } from './axiosInstance';

export const accessApi = {
    myAccess: () => api.get('/auth/me/access').then((r) => r.data.data),
    listRoles: () => api.get('/access/roles').then((r) => r.data.data),
    createRole: (payload) => api.post('/access/roles', payload).then((r) => r.data.data),
    listPermissions: () => api.get('/access/permissions').then((r) => r.data.data),
    getRolePermissionIds: (roleId) =>
        api.get(`/access/roles/${roleId}/permissions`).then((r) => r.data.data),
    updateRolePermissions: (roleId, permissionIds) =>
        api.put(`/access/roles/${roleId}/permissions`, { permissionIds }).then((r) => r.data.data),
    listFeatures: () => api.get('/access/features').then((r) => r.data.data),
    toggleFeature: (code, enabled) =>
        api.patch(`/access/features/${code}`, { enabled }).then((r) => r.data.data),
    getUserAccess: (userId) =>
    api.get(`/access/users/${userId}`).then((r) => r.data.data),
  listOverrides: (userId) =>
    api.get('/access/overrides', { params: userId ? { userId } : undefined }).then((r) => r.data.data),
  saveOverride: (payload) => api.put('/access/overrides', payload).then((r) => r.data),
    deleteOverride: (userId, permissionId) =>
        api.delete(`/access/overrides/${userId}/${permissionId}`).then((r) => r.data),
};