import { Link, useParams } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { Activity, History, MessageSquare } from 'lucide-react';
import { tasksApi } from '../api/services';
import { extractErrorMessage } from '../api/axiosInstance';
import { EmptyState, ErrorAlert, LoadingState } from '../components/UI';
import { formatDateTime, formatEnumLabel } from '../utils/format';

export function TaskActivityPage() {
  const { taskId } = useParams({ strict: false });

  const taskQuery = useQuery({ queryKey: ['tasks', taskId], queryFn: () => tasksApi.get(taskId) });
  const activityQuery = useQuery({ queryKey: ['tasks', taskId, 'activity'], queryFn: () => tasksApi.activity(taskId) });

  if (taskQuery.isLoading || activityQuery.isLoading) return <LoadingState label="Loading activity history..." />;
  if (taskQuery.error) return <ErrorAlert message={extractErrorMessage(taskQuery.error)} />;

  const task = taskQuery.data;
  const items = activityQuery.data || [];

  return (
    <div style={{ maxWidth: 860 }}>
      <div className="page-header">
        <div>
          <span className="badge badge-neutral" style={{ marginBottom: 6 }}>{task.taskKey}</span>
          <h1 className="page-title">{task.title}</h1>
        </div>
        <Link to="/tasks/$taskId" params={{ taskId }} className="btn btn-secondary">Back to Task</Link>
      </div>

      <div className="tabs">
        <Link to="/tasks/$taskId" params={{ taskId }} className="tab-link">Overview</Link>
        <Link to="/tasks/$taskId/comments" params={{ taskId }} className="tab-link">
          <MessageSquare size={14} style={{ verticalAlign: -2, marginRight: 5 }} /> Comments
        </Link>
        <Link to="/tasks/$taskId/activity" params={{ taskId }} className="tab-link active">
          <History size={14} style={{ verticalAlign: -2, marginRight: 5 }} /> Activity History ({items.length})
        </Link>
      </div>

      <div className="card">
        <div className="card-header"><h2 className="card-title">Audit Timeline</h2></div>
        <div className="card-body">
          {!items.length ? (
            <EmptyState title="No activity recorded yet" />
          ) : (
            <div className="timeline">
              {items.map((entry) => (
                <div key={entry.id} className="timeline-item">
                  <div className="timeline-dot">
                    <Activity size={13} />
                  </div>
                  <div style={{ flex: 1 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
                      <span>
                        <strong>{entry.performedByName}</strong>{' '}
                        <span className="badge badge-primary" style={{ marginLeft: 4 }}>
                          {formatEnumLabel(entry.activityType)}
                        </span>
                      </span>
                      <span style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>
                        {formatDateTime(entry.createdAt)}
                      </span>
                    </div>
                    {(entry.oldValue || entry.newValue) && (
                      <div style={{ fontSize: 13, color: 'var(--color-text-secondary)', marginTop: 4 }}>
                        {entry.fieldName && <strong>{entry.fieldName}: </strong>}
                        {entry.oldValue && <span style={{ textDecoration: 'line-through', color: 'var(--color-text-muted)' }}>{entry.oldValue}</span>}
                        {entry.oldValue && entry.newValue && ' → '}
                        {entry.newValue && <strong style={{ color: 'var(--color-text)' }}>{entry.newValue}</strong>}
                      </div>
                    )}
                    {entry.comment && (
                      <div style={{ fontSize: 13, color: 'var(--color-text-secondary)', marginTop: 4, background: '#f8fafc', padding: '6px 10px', borderRadius: 6 }}>
                        {entry.comment}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
