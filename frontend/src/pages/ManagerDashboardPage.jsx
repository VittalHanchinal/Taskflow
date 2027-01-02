import { Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FolderKanban,
  Plus,
  Target,
  Users,
} from 'lucide-react';
import { analyticsApi, projectsApi, tasksApi } from '../api/services';
import { useAuth } from '../auth/AuthContext';
import { PriorityBadge, ProjectStatusBadge } from '../components/Badges';
import { StatusDonutChart } from '../components/Charts';
import { ErrorAlert, LoadingState, ProgressBar, StatCard } from '../components/UI';
import { formatDate } from '../utils/format';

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

export function ManagerDashboardPage() {
  const { user, hasPermission } = useAuth();

  const canCreateProject = hasPermission('PROJECT_CREATE');
  const canCreateTask = hasPermission('TASK_CREATE');
  const canViewProjects = hasPermission('PROJECT_VIEW');
  const canViewWorkload = hasPermission('WORKLOAD_VIEW_TEAM');

  const projectStats = useQuery({
    queryKey: ['projects', 'stats'],
    queryFn: projectsApi.stats,
    enabled: canViewProjects,
  });
  const taskStats = useQuery({
    queryKey: ['dashboard', 'stats'],
    queryFn: analyticsApi.dashboardStats,
  });
  const myProjects = useQuery({
    queryKey: ['projects', 'my'],
    queryFn: projectsApi.my,
    enabled: canViewProjects,
  });
  const reviewQueue = useQuery({
    queryKey: ['tasks', 'review-queue'],
    queryFn: () => tasksApi.list({ status: 'IN_REVIEW', page: 0, size: 8 }),
  });
  const teamWorkload = useQuery({
    queryKey: ['workload', 'team', 'dashboard'],
    queryFn: analyticsApi.workloads,
    enabled: canViewWorkload,
  });

  if ((canViewProjects && projectStats.isLoading) || taskStats.isLoading) {
    return <LoadingState label="Loading Project Manager Dashboard..." />;
  }

  const p = projectStats.data;
  const t = taskStats.data;
  const totalTasks = t?.totalTasks ?? 0;
  const completionRate = totalTasks > 0 ? Math.round(((t?.completedTasks ?? 0) / totalTasks) * 100) : 0;

  const taskSegments = [
    { label: 'To Do', value: t?.pendingTasks ?? 0, color: '#64748b' },
    { label: 'In Progress', value: t?.inProgressTasks ?? 0, color: '#ea580c' },
    { label: 'In Review', value: t?.inReviewTasks ?? 0, color: '#f59e0b' },
    { label: 'Completed', value: t?.completedTasks ?? 0, color: '#059669' },
  ];

  const workloads = (teamWorkload.data || []).slice(0, 5);

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">{getGreeting()}, {user?.firstName || 'Manager'}</h1>
          <span className="dash-date-pill">{getTodayLabel()} · {user?.jobTitle || 'Lead'}</span>
        </div>
        <div className="header-actions">
          {canCreateProject && (
            <Link to="/projects/new" className="btn btn-secondary">
              <Plus size={15} /> Create Project
            </Link>
          )}
          {canCreateTask && (
            <Link to="/tasks/new" className="btn btn-primary">
              <Plus size={15} /> Create Task
            </Link>
          )}
        </div>
      </div>

      <ErrorAlert message={projectStats.error?.message || taskStats.error?.message} />

      <div className="hero-strip">
        <div className="hero-metric">
          <div className="hero-metric-icon"><FolderKanban size={16} /></div>
          <div>
            <div className="hero-metric-label">Managed Projects</div>
            <div className="hero-metric-value">{canViewProjects ? (p?.totalProjects ?? 0) : '—'}</div>
          </div>
        </div>
        <div className="hero-metric">
          <div className="hero-metric-icon"><ClipboardCheck size={16} /></div>
          <div>
            <div className="hero-metric-label">Awaiting Review</div>
            <div className="hero-metric-value">{t?.inReviewTasks ?? 0}</div>
          </div>
        </div>
        <div className="hero-metric">
          <div className="hero-metric-icon"><Target size={16} /></div>
          <div>
            <div className="hero-metric-label">Team Tasks</div>
            <div className="hero-metric-value">{totalTasks}</div>
          </div>
        </div>
        <div className="hero-metric">
          <div className="hero-metric-icon"><Activity size={16} /></div>
          <div>
            <div className="hero-metric-label">Delivery Rate</div>
            <div className="hero-metric-value">{completionRate}%</div>
          </div>
        </div>
      </div>

      <div className="stats-grid-4">
        <StatCard
          label="Review Queue"
          value={t?.inReviewTasks ?? 0}
          hint="Needs reviewer approval"
          pill="Action"
          pillBg="#fffbeb"
          pillColor="#d97706"
          icon={ClipboardCheck}
          iconBg="linear-gradient(135deg, #fbbf24, #d97706)"
          to="/tasks/board"
          search={{ status: 'IN_REVIEW' }}
        />
        <StatCard
          label="In Progress"
          value={t?.inProgressTasks ?? 0}
          hint="Active team execution"
          pill={`${t?.pendingTasks ?? 0} To Do`}
          pillBg="#fff7ed"
          pillColor="#ea580c"
          icon={Clock}
          iconBg="linear-gradient(135deg, #f97316, #ea580c)"
          to="/tasks/board"
          search={{ status: 'IN_PROGRESS' }}
        />
        <StatCard
          label="Overdue Risks"
          value={t?.overdueTasks ?? 0}
          hint={`${t?.criticalActiveTasks ?? 0} critical active`}
          pill={t?.overdueTasks > 0 ? 'Escalate' : 'Clear'}
          pillBg="#fef2f2"
          pillColor="#dc2626"
          icon={AlertCircle}
          iconBg="linear-gradient(135deg, #ef4444, #dc2626)"
          to="/tasks/board"
          search={{ overdueOnly: true }}
        />
        <StatCard
          label="Delivered"
          value={t?.completedTasks ?? 0}
          hint={`of ${totalTasks} total tasks`}
          pill={`${completionRate}%`}
          pillBg="#ecfdf5"
          pillColor="#059669"
          icon={CheckCircle2}
          iconBg="linear-gradient(135deg, #10b981, #059669)"
          to="/tasks/board"
          search={{ status: 'COMPLETED' }}
        />
      </div>

      <div className="two-col" style={{ marginBottom: 14 }}>
        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">
                Your Projects
                <span className="dash-count-pill">{myProjects.data?.length ?? 0}</span>
              </h2>
              <p className="card-subtitle">Completion progress across managed projects</p>
            </div>
            {canViewProjects && <Link to="/projects" className="btn btn-secondary btn-sm">All Projects</Link>}
          </div>
          <div className="card-body">
            {canViewProjects ? (
              <div className="dash-project-list">
                {(myProjects.data || []).slice(0, 4).map((proj) => (
                  <div key={proj.id} className="dash-project-item">
                    <div className="dash-project-head">
                      <Link to="/projects/$projectId" params={{ projectId: String(proj.id) }} className="dash-project-name">
                        {proj.name}
                      </Link>
                      <ProjectStatusBadge status={proj.status} />
                    </div>
                    <div className="dash-project-meta">
                      {proj.completedTasks}/{proj.totalTasks} completed · {proj.memberCount} members · Ends {formatDate(proj.endDate)}
                    </div>
                    <ProgressBar value={proj.completionPercentage} />
                  </div>
                ))}
                {!myProjects.data?.length && (
                  <div style={{ color: 'var(--color-text-muted)', textAlign: 'center', padding: 24 }}>
                    No projects assigned yet.
                  </div>
                )}
              </div>
            ) : (
              <div style={{ color: 'var(--color-text-muted)', textAlign: 'center', padding: 24 }}>
                PROJECT_VIEW permission required to view projects.
              </div>
            )}
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">{canViewWorkload ? 'Team Workload' : 'Task Breakdown'}</h2>
              <p className="card-subtitle">
                {canViewWorkload ? 'Active & overdue load per team member' : 'Status distribution across tasks'}
              </p>
            </div>
            <Link to={canViewWorkload ? '/workload' : '/tasks/board'} className="btn btn-ghost btn-sm">
              {canViewWorkload ? 'Full Report' : 'Board'}
            </Link>
          </div>
          <div className="card-body">
            {canViewWorkload && workloads.length > 0 ? (
              <div className="dash-project-list">
                {workloads.map((w) => {
                  const pct = w.totalAssignedTasks ? (w.completedTasks / w.totalAssignedTasks) * 100 : 0;
                  return (
                    <div key={w.employeeId} className="dash-project-item">
                      <div className="dash-project-head">
                        <span className="dash-project-name" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                          <Users size={13} style={{ color: 'var(--color-primary)' }} />
                          {w.employeeName}
                        </span>
                        <span style={{ fontSize: 11, fontWeight: 600, color: w.overdueTasks > 0 ? 'var(--color-danger)' : 'var(--color-text-muted)' }}>
                          {w.overdueTasks > 0 ? `${w.overdueTasks} overdue` : `${w.inProgressTasks + w.pendingTasks} open`}
                        </span>
                      </div>
                      <div className="dash-project-meta">
                        {w.completedTasks}/{w.totalAssignedTasks} done · {w.inReviewTasks} in review
                      </div>
                      <ProgressBar value={pct} />
                    </div>
                  );
                })}
              </div>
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

      <div className="card">
        <div className="card-header">
          <h2 className="card-title">
            Tasks Awaiting Your Review
            <span className="dash-count-pill">{reviewQueue.data?.content?.length ?? 0}</span>
          </h2>
          <Link to="/tasks/board" className="btn btn-ghost btn-sm">Open Board</Link>
        </div>
        <div className="table-wrapper">
          <table className="data-table">
            <thead>
              <tr>
                <th>Task</th>
                <th>Project</th>
                <th>Assignee</th>
                <th>Priority</th>
                <th>Due Date</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {(reviewQueue.data?.content || []).map((task) => (
                <tr key={task.id}>
                  <td>
                    <Link to="/tasks/$taskId" params={{ taskId: String(task.id) }} style={{ fontWeight: 600 }}>
                      {task.title}
                    </Link>
                    <div className="cell-sub">{task.taskKey}</div>
                  </td>
                  <td>{task.projectName}</td>
                  <td>{task.assigneeName}</td>
                  <td><PriorityBadge priority={task.priority} /></td>
                  <td>{formatDate(task.dueDate)}</td>
                  <td>
                    <Link to="/tasks/$taskId" params={{ taskId: String(task.id) }} className="btn btn-primary btn-sm">
                      {task.reviewerId === user?.id || hasPermission('TASK_APPROVE') ? 'Review' : 'View'}
                    </Link>
                  </td>
                </tr>
              ))}
              {!reviewQueue.data?.content?.length && (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', color: 'var(--color-text-muted)', padding: 28 }}>
                    Review queue is clear.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
