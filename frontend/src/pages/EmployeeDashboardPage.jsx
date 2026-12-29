import { Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  Clock,
  FolderKanban,
  KanbanSquare,
  Target,
  TrendingUp,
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
  const { user } = useAuth();
  const workload = useQuery({ queryKey: ['workload', 'me'], queryFn: analyticsApi.myWorkload });
  const myProjects = useQuery({ queryKey: ['projects', 'my'], queryFn: projectsApi.my });
  const myTasks = useQuery({
    queryKey: ['tasks', 'my', 'dashboard'],
    queryFn: () => tasksApi.my({ page: 0, size: 8, sortBy: 'dueDate', sortDir: 'asc' }),
  });

  if (workload.isLoading || myTasks.isLoading) {
    return <LoadingState label="Loading Employee Dashboard..." />;
  }

  const w = workload.data;
  const totalTasks = w?.totalAssignedTasks ?? 0;
  const completionRate = totalTasks > 0 ? Math.round(((w?.completedTasks ?? 0) / totalTasks) * 100) : 0;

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
          <p className="page-subtitle">{getTodayLabel()}</p>
        </div>
        <div className="header-actions">
          <Link to="/tasks/board" className="btn btn-secondary">
            <KanbanSquare size={15} /> Kanban Board
          </Link>
          <Link to="/my-tasks" className="btn btn-primary">Go to My Tasks</Link>
        </div>
      </div>

      <ErrorAlert message={workload.error?.message || myTasks.error?.message} />

      <div className="hero-strip">
        <div className="hero-metric">
          <div className="hero-metric-icon"><Target size={22} /></div>
          <div>
            <div className="hero-metric-label">Assigned Tasks</div>
            <div className="hero-metric-value">{totalTasks}</div>
          </div>
        </div>
        <div className="hero-metric">
          <div className="hero-metric-icon"><Activity size={22} /></div>
          <div>
            <div className="hero-metric-label">Productivity</div>
            <div className="hero-metric-value">{completionRate}%</div>
          </div>
        </div>
        <div className="hero-metric">
          <div className="hero-metric-icon"><Clock size={22} /></div>
          <div>
            <div className="hero-metric-label">In Progress</div>
            <div className="hero-metric-value">{w?.inProgressTasks ?? 0}</div>
          </div>
        </div>
        <div className="hero-metric">
          <div className="hero-metric-icon"><FolderKanban size={22} /></div>
          <div>
            <div className="hero-metric-label">My Projects</div>
            <div className="hero-metric-value">{myProjects.data?.length ?? 0}</div>
          </div>
        </div>
      </div>

      <div className="stats-grid-4">
        <StatCard
          label="Completed"
          value={w?.completedTasks ?? 0}
          hint="Approved tasks"
          pill={`${completionRate}%`}
          pillBg="#ecfdf5"
          pillColor="#059669"
          icon={CheckCircle2}
          iconBg="linear-gradient(135deg, #10b981, #059669)"
          to="/my-tasks"
          search={{ status: 'COMPLETED' }}
        />
        <StatCard
          label="In Progress"
          value={w?.inProgressTasks ?? 0}
          hint="Active work"
          pill={w?.inProgressTasks ?? 0}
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
          hint="Submitted for approval"
          pill={w?.inReviewTasks ?? 0}
          pillBg="#fef2f2"
          pillColor="#dc2626"
          icon={AlertCircle}
          iconBg="linear-gradient(135deg, #ef4444, #dc2626)"
          to="/my-tasks"
          search={{ status: 'IN_REVIEW' }}
        />
        <StatCard
          label="Overdue"
          value={w?.overdueTasks ?? 0}
          hint="Past due date"
          pill={`${w?.pendingTasks ?? 0} To Do`}
          pillBg="#fffbeb"
          pillColor="#d97706"
          icon={TrendingUp}
          iconBg="linear-gradient(135deg, #fbbf24, #d97706)"
          to="/my-tasks"
          search={{ overdueOnly: true }}
        />
      </div>

      <div className="two-col" style={{ marginBottom: 14 }}>
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">Upcoming Deadlines</h2>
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
                      <div style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>{task.projectName}</div>
                    </td>
                    <td><TaskStatusBadge status={task.status} /></td>
                    <td><PriorityBadge priority={task.priority} /></td>
                    <td style={{ color: task.overdue ? 'var(--color-danger)' : 'inherit', fontWeight: task.overdue ? 600 : 400 }}>
                      {formatDate(task.dueDate)}
                    </td>
                  </tr>
                ))}
                {!myTasks.data?.content?.length && (
                  <tr>
                    <td colSpan={4} style={{ textAlign: 'center', color: 'var(--color-text-muted)', padding: 32 }}>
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
              <h2 className="card-title">Overall Performance</h2>
              <p className="card-subtitle">Personal completion breakdown</p>
            </div>
            <Link to="/workload" className="btn btn-ghost btn-sm">Details</Link>
          </div>
          <div className="card-body">
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, marginBottom: 18 }}>
              <span style={{ fontSize: 34, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>{completionRate}%</span>
              <span style={{ color: 'var(--color-success)', fontWeight: 600, fontSize: 13 }}>
                {w?.completedTasks ?? 0} / {totalTasks} done
              </span>
            </div>
            <StatusDonutChart segments={taskSegments} centerLabel="My Tasks" />
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <h2 className="card-title">Assigned Projects</h2>
          <Link to="/projects" className="btn btn-ghost btn-sm">All projects</Link>
        </div>
        <div className="card-body" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 18 }}>
          {(myProjects.data || []).map((proj) => (
            <div key={proj.id} style={{ border: '1px solid var(--color-border)', borderRadius: 12, padding: 16 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                <Link to="/projects/$projectId" params={{ projectId: String(proj.id) }} style={{ fontWeight: 600 }}>
                  {proj.name}
                </Link>
                <ProjectStatusBadge status={proj.status} />
              </div>
              <div style={{ fontSize: 12, color: 'var(--color-text-muted)', marginBottom: 10 }}>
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
  );
}
