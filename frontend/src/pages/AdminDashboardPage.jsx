import { useState } from 'react';
import { Link } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  AlertCircle,
  BarChart3,
  FolderKanban,
  Play,
  Plus,
  ShieldCheck,
  Target,
  UserCheck,
  Users,
} from 'lucide-react';
import { analyticsApi, projectsApi, tasksApi, usersApi } from '../api/services';
import { useAuth } from '../auth/AuthContext';
import { extractErrorMessage } from '../api/axiosInstance';
import { ProjectStatusBadge, PriorityBadge, TaskStatusBadge } from '../components/Badges';
import { HorizontalBarList, StatusDonutChart } from '../components/Charts';
import { ErrorAlert, LoadingState, ProgressBar, StatCard, SuccessAlert } from '../components/UI';
import { formatDate } from '../utils/format';
import { guessTeamRoleFromJobTitle, TEAM_ROLES } from '../utils/teamRoles';

function getGreeting() {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good Morning';
  if (hour < 17) return 'Good Afternoon';
  return 'Good Evening';
}

function getTodayLabel() {
  return new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
}

export function AdminDashboardPage() {
  const { user, hasPermission } = useAuth();
  const queryClient = useQueryClient();
  const [feedback, setFeedback] = useState('');
  const [actionError, setActionError] = useState('');

  const canManageUsers = hasPermission('USER_MANAGE');
  const canManageAccess = hasPermission('ACCESS_MANAGE');
  const canCreateProject = hasPermission('PROJECT_CREATE');
  const canViewProjects = hasPermission('PROJECT_VIEW');

  const userStats = useQuery({
    queryKey: ['users', 'stats'],
    queryFn: usersApi.stats,
    enabled: canManageUsers,
  });
  const allUsersQuery = useQuery({
    queryKey: ['users', 'role-breakdown'],
    queryFn: () => usersApi.list({ page: 0, size: 100 }),
    enabled: canManageUsers,
  });
  const projectStats = useQuery({
    queryKey: ['projects', 'stats'],
    queryFn: projectsApi.stats,
    enabled: canViewProjects,
  });
  const dashboardStats = useQuery({
    queryKey: ['dashboard', 'stats'],
    queryFn: analyticsApi.dashboardStats,
  });
  const projectsQuery = useQuery({
    queryKey: ['projects', 'recent'],
    queryFn: () => projectsApi.list({ page: 0, size: 5, sortBy: 'updatedAt', sortDir: 'desc' }),
    enabled: canViewProjects,
  });
  const overdueQuery = useQuery({
    queryKey: ['tasks', 'overdue', 'preview'],
    queryFn: () => tasksApi.overdue({ page: 0, size: 5 }),
  });

  const runOverdueMutation = useMutation({
    mutationFn: tasksApi.runOverdueNow,
    onSuccess: (res) => {
      setActionError('');
      setFeedback(`Overdue scan complete. ${res.newlyNotified} newly flagged task(s).`);
      queryClient.invalidateQueries({ queryKey: ['tasks'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (err) => setActionError(extractErrorMessage(err)),
  });

  if (
    (canManageUsers && userStats.isLoading) ||
    (canViewProjects && projectStats.isLoading) ||
    dashboardStats.isLoading
  ) {
    return <LoadingState label="Loading Admin Dashboard..." />;
  }

  const u = userStats.data;
  const p = projectStats.data;
  const t = dashboardStats.data;

  const totalTasks = t?.totalTasks ?? 0;
  const completionRate = totalTasks > 0 ? Math.round(((t?.completedTasks ?? 0) / totalTasks) * 100) : 0;

  const allUsers = allUsersQuery.data?.content || [];
  const LEADERSHIP_SET = new Set(['MANAGER', 'PRODUCT_OWNER', 'SCRUM_MASTER', 'TEAM_LEAD']);
  const roleCounts = { ADMIN: 0 };
  for (const r of TEAM_ROLES) roleCounts[r.value] = 0;
  let leaderCount = 0;
  let deliveryCount = 0;
  for (const usr of allUsers) {
    if (usr.role === 'ADMIN') {
      roleCounts.ADMIN += 1;
    } else {
      const mapped = guessTeamRoleFromJobTitle(usr.jobTitle);
      roleCounts[mapped] = (roleCounts[mapped] || 0) + 1;
      if (LEADERSHIP_SET.has(mapped)) leaderCount += 1;
      else deliveryCount += 1;
    }
  }

  const roleSegments = [
    { label: 'Admins', value: roleCounts.ADMIN || (u?.admins ?? 0), color: '#dc2626' },
    ...TEAM_ROLES.map((r) => ({ label: r.label, value: roleCounts[r.value] || 0, color: r.color })),
  ].filter((seg) => seg.value > 0);

  const projectBars = [
    { label: 'Not Assigned', value: p?.plannedProjects ?? 0, total: p?.totalProjects ?? 0, color: '#64748b' },
    { label: 'Active', value: p?.activeProjects ?? 0, total: p?.totalProjects ?? 0, color: '#ea580c' },
    { label: 'On Hold', value: p?.onHoldProjects ?? 0, total: p?.totalProjects ?? 0, color: '#f59e0b' },
    { label: 'Completed', value: p?.completedProjects ?? 0, total: p?.totalProjects ?? 0, color: '#059669' },
    { label: 'Cancelled', value: p?.cancelledProjects ?? 0, total: p?.totalProjects ?? 0, color: '#dc2626' },
  ];

  const taskSegments = [
    { label: 'To Do', value: t?.pendingTasks ?? 0, color: '#64748b' },
    { label: 'In Progress', value: t?.inProgressTasks ?? 0, color: '#ea580c' },
    { label: 'In Review', value: t?.inReviewTasks ?? 0, color: '#f59e0b' },
    { label: 'Completed', value: t?.completedTasks ?? 0, color: '#059669' },
  ];

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">{getGreeting()}, {user?.firstName || 'Admin'}</h1>
          <span className="dash-date-pill">{getTodayLabel()} · Organization Overview</span>
        </div>
        <div className="header-actions">
          {canManageAccess && (
            <Link to="/admin/access-control" className="btn btn-secondary">
              <ShieldCheck size={14} /> Access Control
            </Link>
          )}
          {canManageAccess && (
            <button
              className="btn btn-secondary"
              onClick={() => runOverdueMutation.mutate()}
              disabled={runOverdueMutation.isPending}
            >
              <Play size={14} /> {runOverdueMutation.isPending ? 'Scanning...' : 'Overdue Scan'}
            </button>
          )}
          {canCreateProject && (
            <Link to="/projects/new" className="btn btn-primary">
              <Plus size={15} /> New Project
            </Link>
          )}
        </div>
      </div>

      <SuccessAlert message={feedback} />
      <ErrorAlert message={actionError || userStats.error?.message || projectStats.error?.message || dashboardStats.error?.message} />

      <div className="hero-strip">
        <div className="hero-metric">
          <div className="hero-metric-icon"><Users size={16} /></div>
          <div>
            <div className="hero-metric-label">Total Users</div>
            <div className="hero-metric-value">{canManageUsers ? (u?.totalUsers ?? 0) : '—'}</div>
          </div>
        </div>
        <div className="hero-metric">
          <div className="hero-metric-icon"><FolderKanban size={16} /></div>
          <div>
            <div className="hero-metric-label">Active Projects</div>
            <div className="hero-metric-value">{canViewProjects ? (p?.activeProjects ?? 0) : '—'}</div>
          </div>
        </div>
        <div className="hero-metric">
          <div className="hero-metric-icon"><Target size={16} /></div>
          <div>
            <div className="hero-metric-label">Total Tasks</div>
            <div className="hero-metric-value">{totalTasks}</div>
          </div>
        </div>
        <div className="hero-metric">
          <div className="hero-metric-icon"><Activity size={16} /></div>
          <div>
            <div className="hero-metric-label">Org Completion</div>
            <div className="hero-metric-value">{completionRate}%</div>
          </div>
        </div>
      </div>

      <div className="stats-grid-4">
        <StatCard
          label="Active Accounts"
          value={canManageUsers ? (u?.activeUsers ?? 0) : 'Restricted'}
          hint={canManageUsers ? `${u?.inactiveUsers ?? 0} deactivated` : 'Needs USER_MANAGE'}
          pill={canManageUsers ? `${u?.totalUsers ?? 0} total` : 'No access'}
          pillBg="#ecfdf5"
          pillColor="#059669"
          icon={UserCheck}
          iconBg="linear-gradient(135deg, #10b981, #059669)"
          to={canManageUsers ? '/admin/users' : undefined}
        />
        <StatCard
          label="Overdue Risks"
          value={t?.overdueTasks ?? 0}
          hint={`${t?.criticalActiveTasks ?? 0} critical active`}
          pill={`${t?.highActiveTasks ?? 0} High`}
          pillBg="#fef2f2"
          pillColor="#dc2626"
          icon={AlertCircle}
          iconBg="linear-gradient(135deg, #ef4444, #dc2626)"
          to="/tasks/board"
          search={{ overdueOnly: true }}
        />
        <StatCard
          label="Pending Review"
          value={t?.inReviewTasks ?? 0}
          hint="System-wide review queue"
          pill={`${t?.inProgressTasks ?? 0} Active`}
          pillBg="#fff7ed"
          pillColor="#ea580c"
          icon={BarChart3}
          iconBg="linear-gradient(135deg, #f97316, #ea580c)"
          to="/tasks/board"
          search={{ status: 'IN_REVIEW' }}
        />
        <StatCard
          label="Access & Roles"
          value={canManageUsers ? `${leaderCount} Leads` : 'Restricted'}
          hint={canManageUsers ? `${u?.admins ?? 0} Admins · ${deliveryCount} Delivery` : 'Needs USER_MANAGE'}
          pill="RBAC"
          pillBg="#fffbeb"
          pillColor="#d97706"
          icon={ShieldCheck}
          iconBg="linear-gradient(135deg, #fbbf24, #d97706)"
          to={canManageAccess ? '/admin/access-control' : undefined}
        />
      </div>

      <div className="two-col" style={{ marginBottom: 14 }}>
        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Portfolio Health</h2>
              <p className="card-subtitle">All projects grouped by current lifecycle status</p>
            </div>
            {canViewProjects && (
              <Link to="/projects" className="btn btn-secondary btn-sm">All Projects</Link>
            )}
          </div>
          <div className="card-body">
            {canViewProjects ? (
              <HorizontalBarList items={projectBars} />
            ) : (
              <div style={{ color: 'var(--color-text-muted)', padding: 20, textAlign: 'center' }}>
                Project visibility requires the PROJECT_VIEW permission.
              </div>
            )}
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">{canManageUsers ? 'User Distribution' : 'Task Distribution'}</h2>
              <p className="card-subtitle">
                {canManageUsers ? 'Accounts by Employee Role' : 'Live organization task breakdown'}
              </p>
            </div>
            <Link to={canManageUsers ? '/admin/users' : '/tasks/board'} className="btn btn-ghost btn-sm">
              {canManageUsers ? 'Users' : 'Tasks'}
            </Link>
          </div>
          <div className="card-body">
            {canManageUsers ? (
              <>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginBottom: 14 }}>
                  <span className="kpi-headline">{u?.totalUsers ?? 0}</span>
                  <span style={{ color: 'var(--color-success)', fontWeight: 600, fontSize: 12 }}>
                    {u?.activeUsers ?? 0} active
                  </span>
                </div>
                <StatusDonutChart segments={roleSegments} centerLabel="Users" />
              </>
            ) : (
              <>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginBottom: 14 }}>
                  <span className="kpi-headline">{completionRate}%</span>
                  <span style={{ color: 'var(--color-success)', fontWeight: 600, fontSize: 12 }}>
                    {t?.completedTasks ?? 0} / {totalTasks} completed
                  </span>
                </div>
                <StatusDonutChart segments={taskSegments} centerLabel="Tasks" />
              </>
            )}
          </div>
        </div>
      </div>

      <div className="two-col-50">
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">
              Recent Projects
              <span className="dash-count-pill">{projectsQuery.data?.content?.length ?? 0}</span>
            </h2>
            {canViewProjects && <Link to="/projects" className="btn btn-ghost btn-sm">View all</Link>}
          </div>
          <div className="table-wrapper">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Project</th>
                  <th>Manager</th>
                  <th>Status</th>
                  <th style={{ width: 130 }}>Progress</th>
                </tr>
              </thead>
              <tbody>
                {(projectsQuery.data?.content || []).map((proj) => (
                  <tr key={proj.id}>
                    <td>
                      <Link to="/projects/$projectId" params={{ projectId: String(proj.id) }} style={{ fontWeight: 600 }}>
                        {proj.name}
                      </Link>
                      <div className="cell-sub">{proj.projectCode}</div>
                    </td>
                    <td>{proj.managerName}</td>
                    <td><ProjectStatusBadge status={proj.status} teamCount={proj.teamCount} /></td>
                    <td><ProgressBar value={proj.completionPercentage} /></td>
                  </tr>
                ))}
                {!projectsQuery.data?.content?.length && (
                  <tr>
                    <td colSpan={4} style={{ textAlign: 'center', color: 'var(--color-text-muted)', padding: 28 }}>
                      {canViewProjects ? 'No projects created yet.' : 'PROJECT_VIEW permission required.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <h2 className="card-title">
              Overdue Tasks
              <span className="dash-count-pill">{overdueQuery.data?.content?.length ?? 0}</span>
            </h2>
            <Link to="/tasks/board" className="btn btn-ghost btn-sm">Open board</Link>
          </div>
          <div className="table-wrapper">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Task</th>
                  <th>Status</th>
                  <th>Priority</th>
                  <th>Due</th>
                </tr>
              </thead>
              <tbody>
                {(overdueQuery.data?.content || []).map((task) => (
                  <tr key={task.id}>
                    <td>
                      <Link to="/tasks/$taskId" params={{ taskId: String(task.id) }} style={{ fontWeight: 600 }}>
                        {task.title}
                      </Link>
                      <div className="cell-sub">{task.assigneeName}</div>
                    </td>
                    <td><TaskStatusBadge status={task.status} /></td>
                    <td><PriorityBadge priority={task.priority} /></td>
                    <td style={{ color: 'var(--color-danger)', fontWeight: 600, whiteSpace: 'nowrap' }}>
                      {formatDate(task.dueDate)}
                    </td>
                  </tr>
                ))}
                {!overdueQuery.data?.content?.length && (
                  <tr>
                    <td colSpan={4} style={{ textAlign: 'center', color: 'var(--color-text-muted)', padding: 28 }}>
                      All tasks are on schedule.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
