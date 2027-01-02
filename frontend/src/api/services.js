import { api } from './axiosInstance';

export const authApi = {
  login: (payload) => api.post('/auth/login', payload).then((r) => r.data.data),
  refresh: () => api.post('/auth/refresh').then((r) => r.data.data),
  logout: () => api.post('/auth/logout').then((r) => r.data),
  me: () => api.get('/auth/me').then((r) => r.data.data),
  activateAccount: (payload) => api.post('/auth/activate', payload).then((r) => r.data),
  forgotPassword: (payload) => api.post('/auth/forgot-password', payload).then((r) => r.data),
  resetPassword: (payload) => api.post('/auth/reset-password', payload).then((r) => r.data),
};

export const usersApi = {
  list: (params) => api.get('/users', { params }).then((r) => r.data.data),
  get: (id) => api.get(`/users/${id}`).then((r) => r.data.data),
  create: (payload) => api.post('/users', payload).then((r) => r.data.data),
  resendInvite: (id) => api.post(`/users/${id}/resend-invite`).then((r) => r.data),
  updateStatus: (id, active) => api.patch(`/users/${id}/status`, { active }).then((r) => r.data.data),
  stats: () => api.get('/users/stats').then((r) => r.data.data),
};

export const projectsApi = {
  list: (params) => api.get('/projects', { params }).then((r) => r.data.data),
  my: () => api.get('/projects/my').then((r) => r.data.data),
  get: (id) => api.get(`/projects/${id}`).then((r) => r.data.data),
  create: (payload) => api.post('/projects', payload).then((r) => r.data.data),
  update: (id, payload) => api.put(`/projects/${id}`, payload).then((r) => r.data.data),
  assignManager: (id, managerId) => api.patch(`/projects/${id}/manager`, { managerId }).then((r) => r.data.data),
  remove: (id) => api.delete(`/projects/${id}`).then((r) => r.data),
  members: (id) => api.get(`/projects/${id}/members`).then((r) => r.data.data),
  addMember: (id, payload) => api.post(`/projects/${id}/members`, payload).then((r) => r.data.data),
  removeMember: (id, userId) => api.delete(`/projects/${id}/members/${userId}`).then((r) => r.data),
  audit: (id) => api.get(`/projects/${id}/audit`).then((r) => r.data.data),
  stats: () => api.get('/projects/stats').then((r) => r.data.data),
};

export const tasksApi = {
  list: (params) => api.get('/tasks', { params }).then((r) => r.data.data),
  my: (params) => api.get('/tasks/my', { params }).then((r) => r.data.data),
  overdue: (params) => api.get('/tasks/overdue', { params }).then((r) => r.data.data),
  get: (id) => api.get(`/tasks/${id}`).then((r) => r.data.data),
  subtasks: (id) => api.get(`/tasks/${id}/subtasks`).then((r) => r.data.data),
  create: (payload) => api.post('/tasks', payload).then((r) => r.data.data),
  update: (id, payload) => api.put(`/tasks/${id}`, payload).then((r) => r.data.data),
  reassign: (id, assigneeId) => api.patch(`/tasks/${id}/assign`, { assigneeId }).then((r) => r.data.data),
  claim: (id) => api.post(`/tasks/${id}/claim`).then((r) => r.data.data),
  assignReviewer: (id, reviewerId) => api.patch(`/tasks/${id}/reviewer`, { reviewerId }).then((r) => r.data.data),
  updateStatus: (id, status, note) => api.patch(`/tasks/${id}/status`, { status, note }).then((r) => r.data.data),
  approve: (id) => api.post(`/tasks/${id}/approve`).then((r) => r.data.data),
  reject: (id, reason) => api.post(`/tasks/${id}/reject`, { reason }).then((r) => r.data.data),
  remove: (id) => api.delete(`/tasks/${id}`).then((r) => r.data),
  comments: (id) => api.get(`/tasks/${id}/comments`).then((r) => r.data.data),
  addComment: (id, content) => api.post(`/tasks/${id}/comments`, { content }).then((r) => r.data.data),
  activity: (id) => api.get(`/tasks/${id}/activity`).then((r) => r.data.data),
  projectProgress: (projectId) => api.get(`/tasks/projects/${projectId}/progress`).then((r) => r.data.data),
  runOverdueNow: () => api.post('/tasks/overdue/run-now').then((r) => r.data.data),
};

export const sprintsApi = {
  byProject: (projectId) => api.get(`/tasks/sprints/project/${projectId}`).then((r) => r.data.data),
  create: (payload) => api.post('/tasks/sprints', payload).then((r) => r.data.data),
  start: (sprintId) => api.post(`/tasks/sprints/${sprintId}/start`).then((r) => r.data.data),
  complete: (sprintId) => api.post(`/tasks/sprints/${sprintId}/complete`).then((r) => r.data.data),
  assignTask: (taskId, sprintId) =>
    api.patch(`/tasks/sprints/assign-task/${taskId}`, null, { params: sprintId ? { sprintId } : {} }).then((r) => r.data),
  remove: (sprintId) => api.delete(`/tasks/sprints/${sprintId}`).then((r) => r.data),
};

export const teamsApi = {
  list: (params) => api.get('/teams', { params }).then((r) => r.data.data),
  get: (id) => api.get(`/teams/${id}`).then((r) => r.data.data),
  create: (payload) => api.post('/teams', payload).then((r) => r.data.data),
  update: (id, payload) => api.put(`/teams/${id}`, payload).then((r) => r.data.data),
  remove: (id) => api.delete(`/teams/${id}`).then((r) => r.data),
  addMember: (id, userId, teamRole = 'DEVELOPER') =>
    api.post(`/teams/${id}/members`, { userId, teamRole }).then((r) => r.data.data),
  updateMemberRole: (id, userId, teamRole) =>
    api.patch(`/teams/${id}/members/${userId}/role`, { teamRole }).then((r) => r.data.data),
  removeMember: (id, userId) => api.delete(`/teams/${id}/members/${userId}`).then((r) => r.data),
  byProject: (projectId) => api.get(`/teams/by-project/${projectId}`).then((r) => r.data.data),
  assignToProject: (teamId, projectId) => api.post(`/teams/${teamId}/assign-project/${projectId}`).then((r) => r.data.data),
  unassignFromProject: (teamId, projectId) => api.delete(`/teams/${teamId}/assign-project/${projectId}`).then((r) => r.data),
};

export const notificationsApi = {
  inbox: () => api.get('/tasks/notifications').then((r) => r.data.data),
  markRead: (id) => api.patch(`/tasks/notifications/${id}/read`).then((r) => r.data),
  markAllRead: () => api.post('/tasks/notifications/read-all').then((r) => r.data),
};

export const analyticsApi = {
  dashboardStats: () => api.get('/dashboard/stats').then((r) => r.data.data),
  workloads: () => api.get('/workload').then((r) => r.data.data),
  myWorkload: () => api.get('/workload/me').then((r) => r.data.data),
};
