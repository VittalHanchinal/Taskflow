import { Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  FolderKanban,
  Hand,
  KanbanSquare,
  ListTodo,
} from 'lucide-react';
import { analyticsApi, projectsApi, tasksApi } from '../api/services';
import { useAuth } from '../auth/AuthContext';
import { PriorityBadge, ProjectStatusBadge, TaskStatusBadge } from '../components/Badges';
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

export function EmployeeDashboardPage() {
  const { user, hasPermission } = useAuth();
  const canViewProjects = hasPermission('PROJECT_VIEW');
  const canViewTasks = hasPermission('TASK_VIEW');

  const workload = useQuery({ queryKey: ['workload', 'me'], queryFn: analyticsApi.myWorkload });
  const myProjects = useQuery({
    queryKey: ['projects', 'my'],
    queryFn: projectsApi.my,
    enabled: canViewProjects,
  });
  const myTasks = useQuery({
    queryKey: ['tasks', 'my', 'dashboard'],
    queryFn: () => tasksApi.my({ page: 0, size: 7, sortBy: 'dueDate', sortDir: 'asc' }),
  });
  const openPoolQuery = useQuery({
    queryKey: ['tasks', 'open-pool', 'dashboard'],
    queryFn: () => tasksApi.list({ status: 'TODO', page: 0, size: 12 }),
    enabled: canViewTasks,
  });

  if (workload.isLoading || myTasks.isLoading) {
    return <LoadingState label="Loading Employee Dashboard..." />;
  }

  const w = workload.data;
  const totalTasks = w?.totalAssignedTasks ?? 0;
  const activeCount = (w?.pendingTasks ?? 0) + (w?.inProgressTasks ?? 0);
  const completionRate = totalTasks > 0 ? Math.round(((w?.completedTasks ?? 0) / totalTasks) * 100) : 0;

  const openPoolTasks = (openPoolQuery.data?.content || []).filter((task) => !task.assigneeId).slice(0, 4);

  const taskSegments = [
    { label: 'To Do', value: w?.pendingTasks ?? 0, color: '#64748b' },
    { label: 'In Progress', value: w?.inProgressTasks ?? 0, color: '#ea580c' },
    { label: 'In Review', value: w?.inReviewTasks ?? 0, color: '#f59e0b' },
    { label: 'Completed', value: w?.completedTasks ?? 0, color: '#059669' },
  ];

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">{getGreeting()}, {user?.firstName || 'Team Member'}</h1>
          <span className="dash-date-pill">{getTodayLabel()} · {user?.jobTitle || 'Employee'}</span>
        </div>
        <div className="header-actions">
          {canViewTasks && (
            <Link to="/tasks/board" className="btn btn-secondary">
              <KanbanSquare size={15} /> Task Board
            </Link>
          )}
          <Link to="/my-tasks" className="btn btn-primary">My Tasks</Link>
        </div>
      </div>

      <ErrorAlert message={workload.error?.message || myTasks.error?.message} />

      <div className="hero-strip">
        <div className="hero-metric">
          <div className="hero-metric-icon"><ListTodo size={16} /></div>
          <div>
            <div className="hero-metric-label">My Open Work</div>
            <div className="hero-metric-value">{activeCount}</div>
          </div>
        </div>
        <div className="hero-metric">
          <div className="hero-metric-icon"><Clock size={16} /></div>
          <div>
            <div className="hero-metric-label">Waiting Review</div>
            <div className="hero-metric-value">{w?.inReviewTasks ?? 0}</div>
          </div>
        </div>
        <div className="hero-metric">
          <div className="hero-metric-icon"><CheckCircle2 size={16} /></div>
          <div>
            <div className="hero-metric-label">Completed</div>
            <div className="hero-metric-value">{w?.completedTasks ?? 0}</div>
          </div>
        </div>
        <div className="hero-metric">
          <div className="hero-metric-icon"><FolderKanban size={16} /></div>
          <div>
            <div className="hero-metric-label">My Projects</div>
            <div className="hero-metric-value">{canViewProjects ? (myProjects.data?.length ?? 0) : '—'}</div>
          </div>
        </div>
      </div>

      <div className="stats-grid-4">
        <StatCard
          label="To Do"
          value={w?.pendingTasks ?? 0}
          hint="Ready for you to start"
          pill="Queue"
          pillBg="#f1f5f9"
          pillColor="#475569"
          icon={ListTodo}
          iconBg="linear-gradient(135deg, #64748b, #475569)"
          to="/my-tasks"
          search={{ status: 'TODO' }}
        />
        <StatCard
          label="In Progress"
          value={w?.inProgressTasks ?? 0}
          hint="Currently working on"
          pill="Active"
          pillBg="#fff7ed"
          pillColor="#ea580c"
          icon={Clock}
          iconBg="linear-gradient(135deg, #f97316, #ea580c)"
          to="/my-tasks"
          search={{ status: 'IN_PROGRESS' }}
        />
        <StatCard
          label="In Review"
          value={w?.inReviewTasks ?? 0}
          hint="Submitted to reviewer"
          pill="Pending"
          pillBg="#fffbeb"
          pillColor="#d97706"
          icon={CheckCircle2}
          iconBg="linear-gradient(135deg, #fbbf24, #d97706)"
          to="/my-tasks"
          search={{ status: 'IN_REVIEW' }}
        />
        <StatCard
          label="Overdue"
          value={w?.overdueTasks ?? 0}
          hint="Needs immediate focus"
          pill={w?.overdueTasks > 0 ? 'Urgent' : 'On Track'}
          pillBg="#fef2f2"
          pillColor="#dc2626"
          icon={AlertCircle}
          iconBg="linear-gradient(135deg, #ef4444, #dc2626)"
          to="/my-tasks"
          search={{ overdueOnly: true }}
        />
      </div>

      <div className="two-col" style={{ marginBottom: 14 }}>
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">
              Upcoming Deadlines
              <span className="dash-count-pill">{myTasks.data?.content?.length ?? 0}</span>
            </h2>
            <Link to="/my-tasks" className="btn btn-ghost btn-sm">View all</Link>
          </div>
          <div className="table-wrapper">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Task</th>
                  <th>Status</th>
                  <th>Priority</th>
                  <th>Due Date</th>
                </tr>
              </thead>
              <tbody>
                {(myTasks.data?.content || []).map((task) => (
                  <tr key={task.id}>
                    <td>
                      <Link to="/tasks/$taskId" params={{ taskId: String(task.id) }} style={{ fontWeight: 600 }}>
                        {task.title}
                      </Link>
                      <div className="cell-sub">{task.projectName}</div>
                    </td>
                    <td><TaskStatusBadge status={task.status} /></td>
                    <td><PriorityBadge priority={task.priority} /></td>
                    <td style={{ color: task.overdue ? 'var(--color-danger)' : 'inherit', fontWeight: task.overdue ? 600 : 400, whiteSpace: 'nowrap' }}>
                      {formatDate(task.dueDate)}
                    </td>
                  </tr>
                ))}
                {!myTasks.data?.content?.length && (
                  <tr>
                    <td colSpan={4} style={{ textAlign: 'center', color: 'var(--color-text-muted)', padding: 28 }}>
                      No tasks assigned yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">
                Open Tasks to Pick
                <span className="dash-count-pill">{openPoolTasks.length}</span>
              </h2>
              <p className="card-subtitle">Unassigned tasks in your projects</p>
            </div>
            {canViewTasks && <Link to="/tasks/board" className="btn btn-ghost btn-sm">Browse</Link>}
          </div>
          <div className="card-body">
            {openPoolTasks.length > 0 ? (
              <div className="dash-project-list">
                {openPoolTasks.map((task) => (
                  <div key={task.id} className="dash-project-item">
                    <div className="dash-project-head">
                      <Link to="/tasks/$taskId" params={{ taskId: String(task.id) }} className="dash-project-name">
                        {task.title}
                      </Link>
                      <PriorityBadge priority={task.priority} />
                    </div>
                    <div className="dash-project-meta" style={{ marginBottom: 8 }}>
                      {task.projectName} · Due {formatDate(task.dueDate)}
                    </div>
                    <Link to="/tasks/$taskId" params={{ taskId: String(task.id) }} className="btn btn-secondary btn-sm">
                      <Hand size={13} /> View & Pick
                    </Link>
                  </div>
                ))}
              </div>
            ) : (
              <>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginBottom: 14 }}>
                  <span className="kpi-headline">{completionRate}%</span>
                  <span style={{ color: 'var(--color-success)', fontWeight: 600, fontSize: 12 }}>
                    {w?.completedTasks ?? 0} / {totalTasks} done
                  </span>
                </div>
                <StatusDonutChart segments={taskSegments} centerLabel="My Tasks" />
              </>
            )}
          </div>
        </div>
      </div>

      {canViewProjects && (
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">
              Assigned Projects
              <span className="dash-count-pill">{myProjects.data?.length ?? 0}</span>
            </h2>
            <Link to="/projects" className="btn btn-ghost btn-sm">All projects</Link>
          </div>
          <div className="card-body">
            <div className="dash-project-grid">
              {(myProjects.data || []).map((proj) => (
                <div key={proj.id} className="dash-project-item">
                  <div className="dash-project-head">
                    <Link to="/projects/$projectId" params={{ projectId: String(proj.id) }} className="dash-project-name">
                      {proj.name}
                    </Link>
                    <ProjectStatusBadge status={proj.status} />
                  </div>
                  <div className="dash-project-meta">
                    PM: {proj.managerName} · Ends {formatDate(proj.endDate)}
                  </div>
                  <ProgressBar value={proj.completionPercentage} />
                </div>
              ))}
              {!myProjects.data?.length && (
                <div style={{ color: 'var(--color-text-muted)', textAlign: 'center', padding: 20 }}>
                  You are not assigned to any project yet.
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
