import { Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  AlertCircle,
  BarChart3,
  CheckCircle2,
  Clock,
  FolderKanban,
  Plus,
  Target,
  TrendingUp,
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
  const { user } = useAuth();
  const projectStats = useQuery({ queryKey: ['projects', 'stats'], queryFn: projectsApi.stats });
  const taskStats = useQuery({ queryKey: ['dashboard', 'stats'], queryFn: analyticsApi.dashboardStats });
  const myProjects = useQuery({ queryKey: ['projects', 'my'], queryFn: projectsApi.my });
  const reviewQueue = useQuery({ queryKey: ['tasks', 'review-queue'], queryFn: () => tasksApi.list({ status: 'IN_REVIEW', page: 0, size: 8 }), });

  if (projectStats.isLoading || taskStats.isLoading) {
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

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">{getGreeting()}, {user?.firstName || 'Manager'}</h1>
          <p className="page-subtitle">{getTodayLabel()}</p>
        </div>
        <div className="header-actions">
          <Link to="/projects/new" className="btn btn-secondary">
            <Plus size={15} /> Create Project
          </Link>
          <Link to="/tasks/new" className="btn btn-primary">
            <Plus size={15} /> Create Task
          </Link>
        </div>
      </div>

      <ErrorAlert message={projectStats.error?.message || taskStats.error?.message} />

      <div className="hero-strip">
        <div className="hero-metric">
          <div className="hero-metric-icon"><Target size={22} /></div>
          <div>
            <div className="hero-metric-label">Total Tasks</div>
            <div className="hero-metric-value">{totalTasks}</div>
          </div>
        </div>
        <div className="hero-metric">
          <div className="hero-metric-icon"><Activity size={22} /></div>
          <div>
            <div className="hero-metric-label">Completion Rate</div>
            <div className="hero-metric-value">{completionRate}%</div>
          </div>
        </div>
        <div className="hero-metric">
          <div className="hero-metric-icon"><FolderKanban size={22} /></div>
          <div>
            <div className="hero-metric-label">Active Projects</div>
            <div className="hero-metric-value">{p?.activeProjects ?? 0}</div>
          </div>
        </div>
        <div className="hero-metric">
          <div className="hero-metric-icon"><BarChart3 size={22} /></div>
          <div>
            <div className="hero-metric-label">Total Projects</div>
            <div className="hero-metric-value">{p?.totalProjects ?? 0}</div>
          </div>
        </div>
      </div>

      <div className="stats-grid-4">
        <StatCard
          label="Completed Tasks"
          value={t?.completedTasks ?? 0}
          hint={`of ${totalTasks} total`}
          pill={`${completionRate}%`}
          pillBg="#ecfdf5"
          pillColor="#059669"
          icon={CheckCircle2}
          iconBg="linear-gradient(135deg, #10b981, #059669)"
          to="/tasks/board"
          search={{ status: 'COMPLETED' }}
        />
        <StatCard
          label="In Progress"
          value={t?.inProgressTasks ?? 0}
          hint="Currently underway"
          pill={t?.inProgressTasks ?? 0}
          pillBg="#fff7ed"
          pillColor="#ea580c"
          icon={Clock}
          iconBg="linear-gradient(135deg, #f97316, #ea580c)"
          to="/tasks/board"
          search={{ status: 'IN_PROGRESS' }}
        />
        <StatCard
          label="Pending Review"
          value={t?.inReviewTasks ?? 0}
          hint="Awaiting your approval"
          pill={t?.inReviewTasks ?? 0}
          pillBg="#fef2f2"
          pillColor="#dc2626"
          icon={AlertCircle}
          iconBg="linear-gradient(135deg, #ef4444, #dc2626)"
          to="/tasks/board"
          search={{ status: 'IN_REVIEW' }}
        />
        <StatCard
          label="Overdue Tasks"
          value={t?.overdueTasks ?? 0}
          hint="Needs attention"
          pill={`${t?.criticalActiveTasks ?? 0} Critical`}
          pillBg="#fffbeb"
          pillColor="#d97706"
          icon={TrendingUp}
          iconBg="linear-gradient(135deg, #fbbf24, #d97706)"
          to="/tasks/board"
          search={{ overdueOnly: true }}
        />
      </div>

      <div className="two-col" style={{ marginBottom: 14 }}>
        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Your Projects</h2>
              <p className="card-subtitle">Completion progress across managed projects</p>
            </div>
            <Link to="/workload" className="btn btn-secondary btn-sm">Team Workload</Link>
          </div>
          <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {(myProjects.data || []).slice(0, 4).map((proj) => (
              <div key={proj.id} style={{ borderBottom: '1px solid var(--color-border)', paddingBottom: 10 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                  <Link to="/projects/$projectId" params={{ projectId: String(proj.id) }} style={{ fontWeight: 600 }}>
                    {proj.name}
                  </Link>
                  <ProjectStatusBadge status={proj.status} />
                </div>
                <div style={{ fontSize: 12, color: 'var(--color-text-muted)', marginBottom: 6 }}>
                  {proj.completedTasks}/{proj.totalTasks} completed · {proj.memberCount} members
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
        </div>

        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Overall Performance</h2>
              <p className="card-subtitle">Team task status breakdown</p>
            </div>
            <Link to="/tasks/board" className="btn btn-ghost btn-sm">Kanban</Link>
          </div>
          <div className="card-body">
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginBottom: 12 }}>
              <span style={{ fontSize: 24, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>{completionRate}%</span>
              <span style={{ color: 'var(--color-success)', fontWeight: 600, fontSize: 12 }}>
                {t?.completedTasks ?? 0} / {totalTasks} completed
              </span>
            </div>
            <StatusDonutChart segments={taskSegments} centerLabel="Tasks" />
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <h2 className="card-title">Tasks Awaiting Your Review</h2>
          <Link to="/tasks/board" className="btn btn-ghost btn-sm">Open Kanban</Link>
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
                    <div style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>{task.taskKey}</div>
                  </td>
                  <td>{task.projectName}</td>
                  <td>{task.assigneeName}</td>
                  <td><PriorityBadge priority={task.priority} /></td>
                  <td>{formatDate(task.dueDate)}</td>
                  <td>
                    <Link to="/tasks/$taskId" params={{ taskId: String(task.id) }} className="btn btn-primary btn-sm">
                      Review
                    </Link>
                  </td>
                </tr>
              ))}
              {!reviewQueue.data?.content?.length && (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', color: 'var(--color-text-muted)', padding: 32 }}>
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
