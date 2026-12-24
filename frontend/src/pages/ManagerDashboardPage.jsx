import { Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2, Clock, FolderKanban, ListChecks, Plus } from 'lucide-react';
import { analyticsApi, projectsApi, tasksApi } from '../api/services';
import { PriorityBadge, ProjectStatusBadge } from '../components/Badges';
import { LoadingState, ProgressBar, StatCard } from '../components/UI';
import { formatDate } from '../utils/format';

export function ManagerDashboardPage() {
  const projectStats = useQuery({ queryKey: ['projects', 'stats'], queryFn: projectsApi.stats });
  const taskStats = useQuery({ queryKey: ['dashboard', 'stats'], queryFn: analyticsApi.dashboardStats });
  const myProjects = useQuery({ queryKey: ['projects', 'my'], queryFn: projectsApi.my });
  const reviewQueue = useQuery({
    queryKey: ['tasks', 'review-queue'],
    queryFn: () => tasksApi.list({ status: 'IN_REVIEW', page: 0, size: 8 }),
  });

  if (projectStats.isLoading || taskStats.isLoading) {
    return <LoadingState label="Loading Project Manager Dashboard..." />;
  }

  const p = projectStats.data;
  const t = taskStats.data;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Project Manager Dashboard</h1>
          <p className="page-subtitle">Track assigned project progress, review submissions, and monitor overdue work.</p>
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

      <div className="stats-grid">
        <StatCard label="Managed Projects" value={p?.totalProjects} hint={`${p?.activeProjects ?? 0} active`} icon={FolderKanban} />
        <StatCard label="Pending Tasks" value={t?.pendingTasks} hint={`${t?.inProgressTasks ?? 0} in progress`} icon={ListChecks} iconBg="#eff6ff" iconColor="#2563eb" />
        <StatCard label="Awaiting Review" value={t?.inReviewTasks} hint="Approve or reject submissions" icon={Clock} iconBg="#fffbeb" iconColor="#d97706" />
        <StatCard label="Completed Tasks" value={t?.completedTasks} hint="Approved tasks" icon={CheckCircle2} iconBg="#ecfdf5" iconColor="#059669" />
        <StatCard label="Overdue Tasks" value={t?.overdueTasks} hint="Needs immediate attention" icon={AlertTriangle} iconBg="#fef2f2" iconColor="#dc2626" />
      </div>

      <div className="two-col">
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">Tasks Awaiting Your Review</h2>
            <Link to="/tasks/board" className="btn btn-ghost btn-sm">View Board</Link>
          </div>
          <div className="table-wrapper">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Task</th>
                  <th>Assignee</th>
                  <th>Priority</th>
                  <th>Due</th>
                </tr>
              </thead>
              <tbody>
                {(reviewQueue.data?.content || []).map((task) => (
                  <tr key={task.id}>
                    <td>
                      <Link to="/tasks/$taskId" params={{ taskId: String(task.id) }} style={{ fontWeight: 600 }}>
                        {task.title}
                      </Link>
                      <div style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>{task.projectName}</div>
                    </td>
                    <td>{task.assigneeName}</td>
                    <td><PriorityBadge priority={task.priority} /></td>
                    <td>{formatDate(task.dueDate)}</td>
                  </tr>
                ))}
                {!reviewQueue.data?.content?.length && (
                  <tr>
                    <td colSpan={4} style={{ textAlign: 'center', color: 'var(--color-text-muted)', padding: 28 }}>
                      Review queue is clear.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <h2 className="card-title">Your Projects</h2>
            <Link to="/workload" className="btn btn-ghost btn-sm">Team Workload</Link>
          </div>
          <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {(myProjects.data || []).map((proj) => (
              <div key={proj.id} style={{ borderBottom: '1px solid var(--color-border)', paddingBottom: 14 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                  <Link to="/projects/$projectId" params={{ projectId: String(proj.id) }} style={{ fontWeight: 600 }}>
                    {proj.name}
                  </Link>
                  <ProjectStatusBadge status={proj.status} />
                </div>
                <div style={{ fontSize: 12, color: 'var(--color-text-muted)', marginBottom: 8 }}>
                  {proj.completedTasks}/{proj.totalTasks} tasks completed · {proj.memberCount} members
                </div>
                <ProgressBar value={proj.completionPercentage} />
              </div>
            ))}
            {!myProjects.data?.length && (
              <div style={{ color: 'var(--color-text-muted)', textAlign: 'center', padding: 20 }}>
                No projects assigned yet.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
