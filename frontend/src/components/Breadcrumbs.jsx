import { Link, useRouterState } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { ChevronRight, Home } from 'lucide-react';
import { projectsApi, tasksApi } from '../api/services';
import { useAuth, getHomePathForRole } from '../auth/AuthContext';

export function Breadcrumbs() {
  const { user, homeRoute } = useAuth();
  const routerState = useRouterState();
  const pathname = routerState.location.pathname || '/';

  const homePath = homeRoute || getHomePathForRole(user?.role, user?.jobTitle);

  const projectMatch = pathname.match(/^\/projects\/([^/]+)(?:\/(members|sprints|board))?$/);
  const projectId = projectMatch && projectMatch[1] !== 'new' ? projectMatch[1] : null;
  const projectSub = projectMatch?.[2] || null;

  const taskMatch = pathname.match(/^\/tasks\/([^/]+)(?:\/(comments|activity))?$/);
  const taskId = taskMatch && taskMatch[1] !== 'board' && taskMatch[1] !== 'new' ? taskMatch[1] : null;
  const taskSub = taskMatch?.[2] || null;

  const projectQuery = useQuery({
    queryKey: ['projects', projectId],
    queryFn: () => projectsApi.get(projectId),
    enabled: Boolean(projectId),
    staleTime: 60_000,
    retry: false,
  });

  const taskQuery = useQuery({
    queryKey: ['tasks', taskId],
    queryFn: () => tasksApi.get(taskId),
    enabled: Boolean(taskId),
    staleTime: 60_000,
    retry: false,
  });

  const crumbs = [{ label: 'Dashboard', to: homePath, isHome: true }];

  const isDashboard =
    pathname === '/' ||
    pathname === '/admin/dashboard' ||
    pathname === '/manager/dashboard' ||
    pathname === '/employee/dashboard';

  if (isDashboard) {
    crumbs[0].current = true;
  } else if (pathname === '/projects') {
    crumbs.push({ label: 'Projects' });
  } else if (pathname === '/projects/new') {
    crumbs.push({ label: 'Projects', to: '/projects' });
    crumbs.push({ label: 'Create Project' });
  } else if (projectId) {
    const projectLabel = projectQuery.data?.name || `Project #${projectId}`;
    crumbs.push({ label: 'Projects', to: '/projects' });
    if (projectSub) {
      crumbs.push({ label: projectLabel, to: '/projects/$projectId', params: { projectId } });
      const subLabels = {
        members: 'Team & Members',
        sprints: 'Sprints & Backlog',
        board: 'Task Board',
      };
      crumbs.push({ label: subLabels[projectSub] || projectSub });
    } else {
      crumbs.push({ label: projectLabel });
    }
  } else if (pathname === '/tasks/board') {
    crumbs.push({ label: 'Task Board' });
  } else if (pathname === '/tasks/new') {
    crumbs.push({ label: 'Task Board', to: '/tasks/board' });
    crumbs.push({ label: 'Create Task' });
  } else if (taskId) {
    const task = taskQuery.data;
    const taskLabel = task?.taskKey || `Task #${taskId}`;
    if (task?.projectId) {
      crumbs.push({ label: 'Projects', to: '/projects' });
      crumbs.push({
        label: task.projectName || `Project #${task.projectId}`,
        to: '/projects/$projectId',
        params: { projectId: String(task.projectId) },
      });
    } else {
      crumbs.push({ label: 'Task Board', to: '/tasks/board' });
    }
    if (taskSub) {
      crumbs.push({ label: taskLabel, to: '/tasks/$taskId', params: { taskId } });
      crumbs.push({ label: taskSub === 'comments' ? 'Comments' : 'Activity History' });
    } else {
      crumbs.push({ label: taskLabel });
    }
  } else if (pathname === '/my-tasks') {
    crumbs.push({ label: 'My Tasks' });
  } else if (pathname === '/teams') {
    crumbs.push({ label: 'Teams' });
  } else if (pathname === '/workload') {
    crumbs.push({ label: 'Reports & Workload' });
  } else if (pathname === '/profile') {
    crumbs.push({ label: 'My Profile' });
  } else if (pathname === '/admin/users') {
    crumbs.push({ label: 'Admin' });
    crumbs.push({ label: 'Users' });
  } else if (pathname === '/admin/access-control') {
    crumbs.push({ label: 'Admin' });
    crumbs.push({ label: 'Access Control' });
  } else {
    crumbs.push({ label: 'Page' });
  }

  return (
    <nav className="breadcrumbs" aria-label="Breadcrumb">
      <ol className="breadcrumbs-list">
        {crumbs.map((item, idx) => {
          const isLast = idx === crumbs.length - 1;
          return (
            <li key={`${item.label}-${idx}`} className="breadcrumbs-item">
              {idx > 0 && <ChevronRight size={13} className="breadcrumbs-sep" aria-hidden="true" />}
              {!isLast && item.to ? (
                <Link
                  to={item.to}
                  params={item.params}
                  className="breadcrumbs-link"
                >
                  {item.isHome && <Home size={13} aria-hidden="true" />}
                  <span>{item.label}</span>
                </Link>
              ) : (
                <span
                  className={isLast ? 'breadcrumbs-current' : 'breadcrumbs-text'}
                  aria-current={isLast ? 'page' : undefined}
                >
                  {item.isHome && <Home size={13} aria-hidden="true" />}
                  <span>{item.label}</span>
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
