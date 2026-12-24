import { Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2, Clock, FolderKanban, ListChecks } from 'lucide-react';
import { analyticsApi, projectsApi, tasksApi } from '../api/services';
import { PriorityBadge, ProjectStatusBadge, TaskStatusBadge } from '../components/Badges';
import { LoadingState, ProgressBar, StatCard } from '../components/UI';
import { formatDate } from '../utils/format';

export function EmployeeDashboardPage() {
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

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">My Dashboard</h1>
          <p className="page-subtitle">Your assigned tasks, upcoming deadlines, and project memberships.</p>
        </div>
        <div className="header-actions">
          <Link to="/my-tasks" className="btn btn-primary">Go to My Tasks</Link>
        </div>
      </div>

      <div className="stats-grid">
        <StatCard label="Assigned Tasks" value={w?.totalAssignedTasks} hint={`${w?.pendingTasks ?? 0} to do`} icon={ListChecks} />
        <StatCard label="In Progress" value={w?.inProgressTasks} hint="Currently working on" icon={Clock} iconBg="#eff6ff" iconColor="#2563eb" />
        <StatCard label="In Review" value={w?.inReviewTasks} hint="Submitted for approval" icon={FolderKanban} iconBg="#fffbeb" iconColor="#d97706" />
        <StatCard label="Completed" value={w?.completedTasks} hint="Approved tasks" icon={CheckCircle2} iconBg="#ecfdf5" iconColor="#059669" />
        <StatCard label="Overdue" value={w?.overdueTasks} hint="Past due date" icon={AlertTriangle} iconBg="#fef2f2" iconColor="#dc2626" />
      </div>

      <div className="two-col">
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
            <h2 className="card-title">Assigned Projects</h2>
            <Link to="/projects" className="btn btn-ghost btn-sm">All projects</Link>
          </div>
          <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {(myProjects.data || []).map((proj) => (
              <div key={proj.id} style={{ borderBottom: '1px solid var(--color-border)', paddingBottom: 14 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                  <Link to="/projects/$projectId" params={{ projectId: String(proj.id) }} style={{ fontWeight: 600 }}>
                    {proj.name}
                  </Link>
                  <ProjectStatusBadge status={proj.status} />
                </div>
                <div style={{ fontSize: 12, color: 'var(--color-text-muted)', marginBottom: 8 }}>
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
    </div>
  );
}
