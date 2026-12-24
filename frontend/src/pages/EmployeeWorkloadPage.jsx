import { useQuery } from '@tanstack/react-query';
import { analyticsApi } from '../api/services';
import { useAuth } from '../auth/AuthContext';
import { EmptyState, ErrorAlert, LoadingState, ProgressBar, StatCard } from '../components/UI';

export function EmployeeWorkloadPage() {
  const { user } = useAuth();
  const isManagerOrAdmin = user?.role === 'ADMIN' || user?.role === 'PROJECT_MANAGER';

  const teamQuery = useQuery({
    queryKey: ['workload', 'team'],
    queryFn: analyticsApi.workloads,
    enabled: isManagerOrAdmin,
  });

  const meQuery = useQuery({
    queryKey: ['workload', 'me'],
    queryFn: analyticsApi.myWorkload,
    enabled: !isManagerOrAdmin,
  });

  if (!isManagerOrAdmin) {
    if (meQuery.isLoading) return <LoadingState label="Loading your workload..." />;
    if (meQuery.error) return <ErrorAlert message={meQuery.error.message} />;
    const w = meQuery.data;
    const completion = w.totalAssignedTasks ? (w.completedTasks / w.totalAssignedTasks) * 100 : 0;

    return (
      <div>
        <div className="page-header">
          <div>
            <h1 className="page-title">My Workload</h1>
            <p className="page-subtitle">Personal breakdown of assigned, active, completed, and overdue tasks.</p>
          </div>
        </div>
        <div className="stats-grid-3">
          <StatCard label="Total Assigned" value={w.totalAssignedTasks} />
          <StatCard label="Pending (TODO)" value={w.pendingTasks} />
          <StatCard label="In Progress" value={w.inProgressTasks} />
          <StatCard label="In Review" value={w.inReviewTasks} />
          <StatCard label="Completed" value={w.completedTasks} />
          <StatCard label="Overdue" value={w.overdueTasks} />
        </div>
        <div className="card">
          <div className="card-body">
            <strong style={{ display: 'block', marginBottom: 10 }}>Personal Completion Rate</strong>
            <ProgressBar value={completion} />
          </div>
        </div>
      </div>
    );
  }

  if (teamQuery.isLoading) return <LoadingState label="Loading employee workload..." />;
  if (teamQuery.error) return <ErrorAlert message={teamQuery.error.message} />;

  const list = teamQuery.data || [];

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Employee Workload</h1>
          <p className="page-subtitle">Monitor task distribution, review bottlenecks, and overdue items across team members.</p>
        </div>
      </div>

      <div className="card">
        {!list.length ? (
          <EmptyState title="No workload data yet" description="Assign tasks to project members to view workload analytics." />
        ) : (
          <div className="table-wrapper">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Employee</th>
                  <th>Total</th>
                  <th>Pending</th>
                  <th>In Progress</th>
                  <th>In Review</th>
                  <th>Completed</th>
                  <th>Overdue</th>
                  <th style={{ width: 160 }}>Completion</th>
                </tr>
              </thead>
              <tbody>
                {list.map((w) => {
                  const pct = w.totalAssignedTasks ? (w.completedTasks / w.totalAssignedTasks) * 100 : 0;
                  return (
                    <tr key={w.employeeId}>
                      <td>
                        <div style={{ fontWeight: 600 }}>{w.employeeName}</div>
                        <div style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>
                          {w.jobTitle || w.employeeEmail || `User #${w.employeeId}`}
                        </div>
                      </td>
                      <td><strong>{w.totalAssignedTasks}</strong></td>
                      <td>{w.pendingTasks}</td>
                      <td>{w.inProgressTasks}</td>
                      <td>{w.inReviewTasks}</td>
                      <td><span className="badge badge-success">{w.completedTasks}</span></td>
                      <td>
                        {w.overdueTasks > 0 ? (
                          <span className="badge badge-danger">{w.overdueTasks}</span>
                        ) : (
                          <span style={{ color: 'var(--color-text-muted)' }}>0</span>
                        )}
                      </td>
                      <td><ProgressBar value={pct} /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
