import { Select } from '../components/CustomSelect';
import { useEffect, useState } from 'react';
import { Link, useSearch } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { tasksApi } from '../api/services';
import { extractErrorMessage } from '../api/axiosInstance';
import { PriorityBadge, TaskStatusBadge } from '../components/Badges';
import { EmptyState, ErrorAlert, LoadingState, Pagination } from '../components/UI';
import { formatDate } from '../utils/format';

export function MyTasksPage() {
  const queryClient = useQueryClient();
  const urlSearch = useSearch({ strict: false });
  const [page, setPage] = useState(0);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState(urlSearch?.status || '');
  const [priority, setPriority] = useState('');
  const [overdueOnly, setOverdueOnly] = useState(urlSearch?.overdueOnly === true || urlSearch?.overdueOnly === 'true');
  const [error, setError] = useState('');

  useEffect(() => {
    if (urlSearch?.status !== undefined) setStatus(urlSearch.status || '');
    if (urlSearch?.overdueOnly !== undefined) setOverdueOnly(urlSearch.overdueOnly === true || urlSearch.overdueOnly === 'true');
    setPage(0);
  }, [urlSearch?.status, urlSearch?.overdueOnly]);

  const query = useQuery({
    queryKey: ['tasks', 'my', page, search, status, priority, overdueOnly],
    queryFn: () =>
      tasksApi.my({
        page,
        size: 12,
        search: search || undefined,
        status: status || undefined,
        priority: priority || undefined,
        overdueOnly: overdueOnly || undefined,
        sortBy: 'dueDate',
        sortDir: 'asc',
      }),
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, target }) => tasksApi.updateStatus(id, target),
    onSuccess: () => {
      setError('');
      queryClient.invalidateQueries({ queryKey: ['tasks'] });
      queryClient.invalidateQueries({ queryKey: ['workload'] });
    },
    onError: (err) => setError(extractErrorMessage(err)),
  });

  const data = query.data;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">My Tasks</h1>
          <p className="page-subtitle">Update your progress and submit completed work for manager review.</p>
        </div>
      </div>

      <ErrorAlert message={error || query.error?.message} />

      <div className="card">
        <div className="card-body" style={{ paddingBottom: 0 }}>
          <div className="toolbar">
            <input
              className="input"
              placeholder="Search my tasks..."
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(0); }}
            />
            <Select className="select" value={status} onChange={(e) => { setStatus(e.target.value); setPage(0); }}>
              <option value="">All Statuses</option>
              <option value="TODO">To Do</option>
              <option value="IN_PROGRESS">In Progress</option>
              <option value="IN_REVIEW">Code Review</option>
              <option value="QA_TESTING">QA Testing</option>
              <option value="COMPLETED">Completed</option>
            </Select>
            <Select className="select" value={priority} onChange={(e) => { setPriority(e.target.value); setPage(0); }}>
              <option value="">All Priorities</option>
              <option value="CRITICAL">Critical</option>
              <option value="HIGH">High</option>
              <option value="MEDIUM">Medium</option>
              <option value="LOW">Low</option>
            </Select>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
              <input type="checkbox" checked={overdueOnly} onChange={(e) => { setOverdueOnly(e.target.checked); setPage(0); }} />
              Overdue only
            </label>
          </div>
        </div>

        {query.isLoading ? (
          <LoadingState label="Loading your tasks..." />
        ) : !data?.content?.length ? (
          <EmptyState title="No tasks assigned" description="Tasks assigned to you will appear here." />
        ) : (
          <>
            <div className="table-wrapper">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Task</th>
                    <th>Project</th>
                    <th>Priority</th>
                    <th>Status</th>
                    <th>Due Date</th>
                    <th>Quick Action</th>
                  </tr>
                </thead>
                <tbody>
                  {data.content.map((t) => (
                    <tr key={t.id}>
                      <td>
                        <Link to="/tasks/$taskId" params={{ taskId: String(t.id) }} style={{ fontWeight: 600 }}>
                          {t.title}
                        </Link>
                        <div style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>
                          {t.taskKey} {t.overdue && <span className="badge badge-danger">Overdue</span>}
                        </div>
                      </td>
                      <td>{t.projectName}</td>
                      <td><PriorityBadge priority={t.priority} /></td>
                      <td><TaskStatusBadge status={t.status} /></td>
                      <td style={{ color: t.overdue ? 'var(--color-danger)' : 'inherit', fontWeight: t.overdue ? 600 : 400 }}>
                        {formatDate(t.dueDate)}
                      </td>
                      <td>
                        {t.status === 'TODO' && (
                          <button
                            className="btn btn-secondary btn-sm"
                            onClick={() => statusMutation.mutate({ id: t.id, target: 'IN_PROGRESS' })}
                          >
                            Start
                          </button>
                        )}
                        {t.status === 'IN_PROGRESS' && (
                          <button
                            className="btn btn-primary btn-sm"
                            onClick={() => statusMutation.mutate({ id: t.id, target: 'IN_REVIEW' })}
                          >
                            Submit for Review
                          </button>
                        )}
                        {(t.status === 'IN_REVIEW' || t.status === 'QA_TESTING' || t.status === 'COMPLETED') && (
                          <Link to="/tasks/$taskId" params={{ taskId: String(t.id) }} className="btn btn-ghost btn-sm">
                            View
                          </Link>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination
              page={data.page}
              totalPages={data.totalPages}
              totalElements={data.totalElements}
              size={data.size}
              onPageChange={setPage}
            />
          </>
        )}
      </div>
    </div>
  );
}
