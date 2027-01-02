import { Select } from '../components/CustomSelect';
import { useState } from 'react';
import { Link } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Edit2, Plus, Trash2 } from 'lucide-react';
import { projectsApi } from '../api/services';
import { extractErrorMessage } from '../api/axiosInstance';
import { useAuth } from '../auth/AuthContext';
import { ProjectStatusBadge } from '../components/Badges';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { EmptyState, ErrorAlert, LoadingState, Pagination, ProgressBar, SuccessAlert } from '../components/UI';
import { formatDate } from '../utils/format';

export function ProjectListPage() {
  const { hasPermission } = useAuth();
  const queryClient = useQueryClient();
  const canCreate = hasPermission('PROJECT_CREATE');
  const canEdit = hasPermission('PROJECT_EDIT');
  const canDelete = hasPermission('PROJECT_DELETE');
  const showActions = canEdit || canDelete;

  const [confirmDelete, setConfirmDelete] = useState(null);
  const [actionError, setActionError] = useState('');
  const [actionSuccess, setActionSuccess] = useState('');

  const [page, setPage] = useState(0);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [sortBy, setSortBy] = useState('updatedAt');

  const query = useQuery({
    queryKey: ['projects', 'list', page, search, status, sortBy],
    queryFn: () =>
      projectsApi.list({
        page,
        size: 10,
        search: search || undefined,
        status: status || undefined,
        sortBy,
        sortDir: 'desc',
      }),
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => projectsApi.remove(id),
    onSuccess: () => {
      setConfirmDelete(null);
      setActionError('');
      setActionSuccess('Project deleted successfully.');
      queryClient.invalidateQueries({ queryKey: ['projects'] });
    },
    onError: (err) => {
      setConfirmDelete(null);
      setActionSuccess('');
      setActionError(extractErrorMessage(err));
    },
  });

  const data = query.data;

  return (
    <div>
      <ErrorAlert message={actionError} />
      <SuccessAlert message={actionSuccess} />
      <div className="page-header">
        <div>
          <h1 className="page-title">Projects</h1>
          <p className="page-subtitle">Browse, search, and track progress across accessible projects.</p>
        </div>
        {canCreate && (
          <Link to="/projects/new" className="btn btn-primary">
            <Plus size={15} /> Create Project
          </Link>
        )}
      </div>

      <ErrorAlert message={query.error?.message} />

      <div className="card">
        <div className="card-body" style={{ paddingBottom: 0 }}>
          <div className="toolbar">
            <input
              className="input"
              placeholder="Search project name or code..."
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(0); }}
            />
            <Select className="select" value={status} onChange={(e) => { setStatus(e.target.value); setPage(0); }}>
              <option value="">All Statuses</option>
              <option value="PLANNED">Not Assigned / Not Started</option>
              <option value="ACTIVE">Active</option>
              <option value="ON_HOLD">On Hold</option>
              <option value="COMPLETED">Completed</option>
              <option value="CANCELLED">Cancelled</option>
            </Select>
            <Select className="select" value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
              <option value="updatedAt">Recently Updated</option>
              <option value="endDate">End Date</option>
              <option value="completionPercentage">Progress %</option>
              <option value="name">Name</option>
            </Select>
          </div>
        </div>

        {query.isLoading ? (
          <LoadingState label="Loading projects..." />
        ) : !data?.content?.length ? (
          <EmptyState
            title="No projects found"
            description="Create a new project or adjust your search filters."
            action={canCreate && <Link to="/projects/new" className="btn btn-primary">Create Project</Link>}
          />
        ) : (
          <>
            <div className="table-wrapper">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Project</th>
                    <th>Manager</th>
                    <th>Team</th>
                    <th>Timeline</th>
                    <th>Members</th>
                    <th>Tasks</th>
                    <th>Status</th>
                    <th style={{ width: 160 }}>Progress</th>
                    {showActions && <th style={{ textAlign: 'right' }}>Actions</th>}
                  </tr>
                </thead>
                <tbody>
                  {data.content.map((proj) => (
                    <tr key={proj.id}>
                      <td>
                        <Link to="/projects/$projectId" params={{ projectId: String(proj.id) }} style={{ fontWeight: 600 }}>
                          {proj.name}
                        </Link>
                        <div style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>{proj.projectCode}</div>
                      </td>
                      <td>{proj.managerName}</td>
                      <td>
                        <span style={{ fontSize: 12.5, fontWeight: 600, color: proj.teamCount > 0 ? '#047857' : 'var(--color-text-muted)' }}>
                          {proj.teamCount > 0
                            ? `${proj.teamCount} team${proj.teamCount > 1 ? 's' : ''}`
                            : 'None'}
                        </span>
                      </td>
                      <td style={{ fontSize: 13 }}>
                        {formatDate(proj.startDate)} – {formatDate(proj.endDate)}
                      </td>
                      <td>{proj.memberCount}</td>
                      <td>{proj.completedTasks}/{proj.totalTasks}</td>
                      <td><ProjectStatusBadge status={proj.status} teamCount={proj.teamCount} /></td>
                      <td><ProgressBar value={proj.completionPercentage} /></td>
                      {showActions && (
                        <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                          <div style={{ display: 'inline-flex', gap: 6 }}>
                            {canEdit && (
                              <Link
                                to="/projects/$projectId"
                                params={{ projectId: String(proj.id) }}
                                className="btn btn-secondary btn-sm"
                                title="View / Edit Project"
                              >
                                <Edit2 size={14} /> Edit
                              </Link>
                            )}
                            {canDelete && (
                              <button
                                className="btn btn-danger btn-sm"
                                title="Delete Project"
                                onClick={() => setConfirmDelete(proj)}
                              >
                                <Trash2 size={14} /> Delete
                              </button>
                            )}
                          </div>
                        </td>
                      )}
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

      <ConfirmDialog
        open={Boolean(confirmDelete)}
        title="Delete project?"
        message={`This will permanently delete "${confirmDelete?.name}" (${confirmDelete?.projectCode}).`}
        confirmLabel="Delete Project"
        danger
        loading={deleteMutation.isPending}
        onCancel={() => setConfirmDelete(null)}
        onConfirm={() => deleteMutation.mutate(confirmDelete.id)}
      />
    </div>
  );
}
