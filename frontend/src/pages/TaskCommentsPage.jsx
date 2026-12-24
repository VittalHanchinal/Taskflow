import { useState } from 'react';
import { Link, useParams } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { History, MessageSquare, Send } from 'lucide-react';
import { tasksApi } from '../api/services';
import { extractErrorMessage } from '../api/axiosInstance';
import { RoleBadge } from '../components/Badges';
import { EmptyState, ErrorAlert, LoadingState } from '../components/UI';
import { formatDateTime } from '../utils/format';

export function TaskCommentsPage() {
  const { taskId } = useParams({ strict: false });
  const queryClient = useQueryClient();
  const [content, setContent] = useState('');
  const [error, setError] = useState('');

  const taskQuery = useQuery({ queryKey: ['tasks', taskId], queryFn: () => tasksApi.get(taskId) });
  const commentsQuery = useQuery({ queryKey: ['tasks', taskId, 'comments'], queryFn: () => tasksApi.comments(taskId) });

  const addMutation = useMutation({
    mutationFn: (text) => tasksApi.addComment(taskId, text),
    onSuccess: () => {
      setContent('');
      setError('');
      queryClient.invalidateQueries({ queryKey: ['tasks', taskId, 'comments'] });
      queryClient.invalidateQueries({ queryKey: ['tasks', taskId, 'activity'] });
    },
    onError: (err) => setError(extractErrorMessage(err)),
  });

  if (taskQuery.isLoading || commentsQuery.isLoading) return <LoadingState label="Loading comments..." />;
  if (taskQuery.error) return <ErrorAlert message={extractErrorMessage(taskQuery.error)} />;

  const task = taskQuery.data;
  const comments = commentsQuery.data || [];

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
        <Link to="/tasks/$taskId/comments" params={{ taskId }} className="tab-link active">
          <MessageSquare size={14} style={{ verticalAlign: -2, marginRight: 5 }} /> Comments ({comments.length})
        </Link>
        <Link to="/tasks/$taskId/activity" params={{ taskId }} className="tab-link">
          <History size={14} style={{ verticalAlign: -2, marginRight: 5 }} /> Activity History
        </Link>
      </div>

      <ErrorAlert message={error} />

      <div className="card" style={{ marginBottom: 20 }}>
        <div className="card-body">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!content.trim()) {
                setError('Comment cannot be empty.');
                return;
              }
              addMutation.mutate(content.trim());
            }}
          >
            <label className="form-label" style={{ display: 'block', marginBottom: 8 }}>Add Comment</label>
            <textarea
              className="textarea"
              placeholder="Share a progress update, question, or review feedback..."
              value={content}
              onChange={(e) => setContent(e.target.value)}
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 10 }}>
              <button type="submit" className="btn btn-primary" disabled={addMutation.isPending || !content.trim()}>
                <Send size={14} /> {addMutation.isPending ? 'Posting...' : 'Post Comment'}
              </button>
            </div>
          </form>
        </div>
      </div>

      <div className="card">
        <div className="card-header"><h2 className="card-title">Discussion</h2></div>
        <div className="card-body">
          {!comments.length ? (
            <EmptyState title="No comments yet" description="Start a conversation about this task above." />
          ) : (
            <div className="comment-list">
              {comments.map((c) => (
                <div key={c.id} className="comment-item">
                  <div className="comment-header">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <strong>{c.authorName}</strong>
                      <RoleBadge role={c.authorRole} />
                    </div>
                    <span style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>
                      {formatDateTime(c.createdAt)}
                    </span>
                  </div>
                  <p style={{ whiteSpace: 'pre-wrap', color: 'var(--color-text-secondary)' }}>{c.content}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
