import { useState } from 'react';
import { Link } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  FolderKanban,
  ListChecks,
  Play,
  Plus,
  Users,
} from 'lucide-react';
import { analyticsApi, projectsApi, tasksApi, usersApi } from '../api/services';
import { extractErrorMessage } from '../api/axiosInstance';
import { ProjectStatusBadge, PriorityBadge, TaskStatusBadge } from '../components/Badges';
import { ErrorAlert, LoadingState, ProgressBar, StatCard, SuccessAlert } from '../components/UI';
import { formatDate } from '../utils/format';

export function AdminDashboardPage() {
  const queryClient = useQueryClient();
  const [feedback, setFeedback] = useState('');
  const [actionError, setActionError] = useState('');

  const userStats = useQuery({ queryKey: ['users', 'stats'], queryFn: usersApi.stats });
  const projectStats = useQuery({ queryKey: ['projects', 'stats'], queryFn: projectsApi.stats });
  const dashboardStats = useQuery({ queryKey: ['dashboard', 'stats'], queryFn: analyticsApi.dashboardStats });
  const projectsQuery = useQuery({
    queryKey: ['projects', 'recent'],
    queryFn: () => projectsApi.list({ page: 0, size: 6, sortBy: 'updatedAt', sortDir: 'desc' }),
  });
  const overdueQuery = useQuery({
    queryKey: ['tasks', 'overdue', 'preview'],
    queryFn: () => tasksApi.overdue({ page: 0, size: 6 }),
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

  if (userStats.isLoading || projectStats.isLoading || dashboardStats.isLoading) {
    return <LoadingState label="Loading Admin Dashboard..." />;
  }

  const u = userStats.data;
  const p = projectStats.data;
  const t = dashboardStats.data;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Admin Dashboard</h1>
          <p className="page-subtitle">Platform-wide metrics across users, projects, and task workflows.</p>
        </div>
        <div className="header-actions">
          <button
            className="btn btn-secondary"
            onClick={() => runOverdueMutation.mutate()}
            disabled={runOverdueMutation.isPending}
          >
            <Play size={15} /> {runOverdueMutation.isPending ? 'Scanning...' : 'Run Overdue Scan'}
          </button>
          <Link to="/projects/new" className="btn btn-primary">
            <Plus size={15} /> New Project
          </Link>
        </div>
      </div>

      <SuccessAlert message={feedback} />
      <ErrorAlert message={actionError || userStats.error?.message || projectStats.error?.message || dashboardStats.error?.message} />

      <div className="stats-grid">
        <StatCard label="Total Projects" value={p?.totalProjects} hint={`${p?.activeProjects ?? 0} active · ${p?.completedProjects ?? 0} completed`} icon={FolderKanban} />
        <StatCard label="Total Users" value={u?.totalUsers} hint={`${u?.activeUsers ?? 0} active · ${u?.projectManagers ?? 0} PMs`} icon={Users} iconBg="#eff6ff" iconColor="#2563eb" />
        <StatCard label="Total Tasks" value={t?.totalTasks} hint={`${t?.pendingTasks ?? 0} pending · ${t?.inProgressTasks ?? 0} in progress`} icon={ListChecks} iconBg="#f5f3ff" iconColor="#7c3aed" />
        <StatCard label="In Review" value={t?.inReviewTasks} hint="Awaiting manager approval" icon={Clock} iconBg="#fffbeb" iconColor="#d97706" />
        <StatCard label="Completed Tasks" value={t?.completedTasks} hint="Approved deliverables" icon={CheckCircle2} iconBg="#ecfdf5" iconColor="#059669" />
        <StatCard label="Overdue Tasks" value={t?.overdueTasks} hint={`${t?.criticalActiveTasks ?? 0} critical active`} icon={AlertTriangle} iconBg="#fef2f2" iconColor="#dc2626" />
      </div>

      <div className="two-col">
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">Recent Projects</h2>
            <Link to="/projects" className="btn btn-ghost btn-sm">View all</Link>
          </div>
          <div className="table-wrapper">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Project</th>
                  <th>Manager</th>
                  <th>Status</th>
                  <th style={{ width: 150 }}>Progress</th>
                </tr>
              </thead>
              <tbody>
                {(projectsQuery.data?.content || []).map((proj) => (
                  <tr key={proj.id}>
                    <td>
                      <Link to="/projects/$projectId" params={{ projectId: String(proj.id) }} style={{ fontWeight: 600 }}>
                        {proj.name}
                      </Link>
                      <div style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>{proj.projectCode}</div>
                    </td>
                    <td>{proj.managerName}</td>
                    <td><ProjectStatusBadge status={proj.status} /></td>
                    <td><ProgressBar value={proj.completionPercentage} /></td>
                  </tr>
                ))}
                {!projectsQuery.data?.content?.length && (
                  <tr>
                    <td colSpan={4} style={{ textAlign: 'center', color: 'var(--color-text-muted)', padding: 28 }}>
                      No projects created yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <h2 className="card-title">Overdue Tasks</h2>
            <Link to="/tasks/board" className="btn btn-ghost btn-sm">Open board</Link>
          </div>
          <div className="table-wrapper">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Task</th>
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
                      <div style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>
                        {task.assigneeName} · <TaskStatusBadge status={task.status} />
                      </div>
                    </td>
                    <td><PriorityBadge priority={task.priority} /></td>
                    <td style={{ color: 'var(--color-danger)', fontWeight: 600 }}>{formatDate(task.dueDate)}</td>
                  </tr>
                ))}
                {!overdueQuery.data?.content?.length && (
                  <tr>
                    <td colSpan={3} style={{ textAlign: 'center', color: 'var(--color-text-muted)', padding: 28 }}>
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
