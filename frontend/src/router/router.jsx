import {
  createRootRoute,
  createRoute,
  createRouter,
  Navigate,
  Outlet,
} from '@tanstack/react-router';
import { AppLayout } from '../components/AppLayout';
import { LoadingState } from '../components/UI';
import { useAuth, getHomePathForRole } from '../auth/AuthContext';

import { LoginPage } from '../pages/LoginPage';
import { ForgotPasswordPage } from '../pages/ForgotPasswordPage';
import { ResetPasswordPage } from '../pages/ResetPasswordPage';
import { ActivateAccountPage } from '../pages/ActivateAccountPage';
import { AdminDashboardPage } from '../pages/AdminDashboardPage';
import { ManagerDashboardPage } from '../pages/ManagerDashboardPage';
import { EmployeeDashboardPage } from '../pages/EmployeeDashboardPage';
import { UserManagementPage } from '../pages/UserManagementPage';
import { AccessControlPage } from '../pages/AccessControlPage';
import { CreateProjectPage } from '../pages/CreateProjectPage';
import { ProjectListPage } from '../pages/ProjectListPage';
import { ProjectDetailsPage } from '../pages/ProjectDetailsPage';
import { ProjectMembersPage } from '../pages/ProjectMembersPage';
import { ProjectSprintsPage } from '../pages/ProjectSprintsPage';
import { TaskBoardPage } from '../pages/TaskBoardPage';
import { CreateTaskPage } from '../pages/CreateTaskPage';
import { TaskDetailsPage } from '../pages/TaskDetailsPage';
import { TaskCommentsPage } from '../pages/TaskCommentsPage';
import { TaskActivityPage } from '../pages/TaskActivityPage';
import { EmployeeWorkloadPage } from '../pages/EmployeeWorkloadPage';
import { MyTasksPage } from '../pages/MyTasksPage';
import { MyProfilePage } from '../pages/MyProfilePage';
import { TeamsPage } from '../pages/TeamsPage';
import { UnauthorizedPage } from '../pages/UnauthorizedPage';

function Protected({ roles, permission, children }) {
  const { user, access, initializing, hasPermission } = useAuth();
  if (initializing) {
    return (
      <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center' }}>
        <LoadingState label="Restoring session..." />
      </div>
    );
  }
  if (!user) {
    return <Navigate to="/login" />;
  }
  if (permission && !hasPermission(permission)) {
    return (
      <AppLayout>
        <UnauthorizedPage />
      </AppLayout>
    );
  }
  const effectiveRole = access?.role || user.role;
  if (roles && !roles.includes(effectiveRole)) {
    return (
      <AppLayout>
        <UnauthorizedPage />
      </AppLayout>
    );
  }
  return <AppLayout>{children}</AppLayout>;
}

function HomeRedirect() {
  const { user, homeRoute, initializing } = useAuth();
  if (initializing) {
    return (
      <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center' }}>
        <LoadingState label="Loading TaskFlow..." />
      </div>
    );
  }
  return <Navigate to={user ? (homeRoute || getHomePathForRole(user.role, user.jobTitle)) : '/login'} />;
}

function LoginRouteView() {
  const { user, homeRoute, initializing } = useAuth();
  if (initializing) {
    return (
      <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center' }}>
        <LoadingState label="Loading TaskFlow..." />
      </div>
    );
  }
  if (user) {
    return <Navigate to={homeRoute || getHomePathForRole(user.role, user.jobTitle)} />;
  }
  return <LoginPage />;
}

const rootRoute = createRootRoute({
  component: () => <Outlet />,
});

const indexRoute = createRoute({ getParentRoute: () => rootRoute, path: '/', component: HomeRedirect });
const loginRoute = createRoute({ getParentRoute: () => rootRoute, path: '/login', component: LoginRouteView });
const forgotPasswordRoute = createRoute({ getParentRoute: () => rootRoute, path: '/forgot-password', component: ForgotPasswordPage });
const resetPasswordRoute = createRoute({ getParentRoute: () => rootRoute, path: '/reset-password', component: ResetPasswordPage });
const activateAccountRoute = createRoute({ getParentRoute: () => rootRoute, path: '/activate', component: ActivateAccountPage });

const adminDashboardRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/admin/dashboard',
  component: () => <Protected roles={['ADMIN']}><AdminDashboardPage /></Protected>,
});

const managerDashboardRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/manager/dashboard',
  component: () => (
    <Protected roles={['PROJECT_MANAGER', 'MANAGER', 'PRODUCT_OWNER', 'SCRUM_MASTER', 'TEAM_LEAD']}>
      <ManagerDashboardPage />
    </Protected>
  ),
});

const employeeDashboardRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/employee/dashboard',
  component: () => (
    <Protected roles={['EMPLOYEE', 'DEVELOPER', 'DESIGNER', 'TESTER']}>
      <EmployeeDashboardPage />
    </Protected>
  ),
});

const userManagementRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/admin/users',
  component: () => <Protected permission="USER_MANAGE"><UserManagementPage /></Protected>,
});

const accessControlRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/admin/access-control',
  component: () => <Protected permission="ACCESS_MANAGE"><AccessControlPage /></Protected>,
});

const createProjectRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/projects/new',
  component: () => <Protected permission="PROJECT_CREATE"><CreateProjectPage /></Protected>,
});

const projectListRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/projects',
  component: () => <Protected><ProjectListPage /></Protected>,
});

const projectDetailsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/projects/$projectId',
  component: () => <Protected><ProjectDetailsPage /></Protected>,
});

const projectMembersRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/projects/$projectId/members',
  component: () => <Protected><ProjectMembersPage /></Protected>,
});

const projectBoardRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/projects/$projectId/board',
  component: () => <Protected><TaskBoardPage /></Protected>,
});

const projectSprintsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/projects/$projectId/sprints',
  component: () => <Protected><ProjectSprintsPage /></Protected>,
});

const taskBoardRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/tasks/board',
  component: () => <Protected><TaskBoardPage /></Protected>,
});

const createTaskRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/tasks/new',
  component: () => <Protected permission="TASK_CREATE"><CreateTaskPage /></Protected>,
});

const taskDetailsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/tasks/$taskId',
  component: () => <Protected><TaskDetailsPage /></Protected>,
});

const taskCommentsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/tasks/$taskId/comments',
  component: () => <Protected><TaskCommentsPage /></Protected>,
});

const taskActivityRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/tasks/$taskId/activity',
  component: () => <Protected><TaskActivityPage /></Protected>,
});

const workloadRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/workload',
  component: () => <Protected><EmployeeWorkloadPage /></Protected>,
});

const myTasksRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/my-tasks',
  component: () => <Protected><MyTasksPage /></Protected>,
});

const profileRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/profile',
  component: () => <Protected><MyProfilePage /></Protected>,
});

const teamsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/teams',
  component: () => <Protected><TeamsPage /></Protected>,
});

const routeTree = rootRoute.addChildren([
  indexRoute,
  loginRoute,
  forgotPasswordRoute,
  resetPasswordRoute,
  activateAccountRoute,
  adminDashboardRoute,
  managerDashboardRoute,
  employeeDashboardRoute,
  userManagementRoute,
  accessControlRoute,
  createProjectRoute,
  projectListRoute,
  projectDetailsRoute,
  projectMembersRoute,
  projectBoardRoute,
  projectSprintsRoute,
  taskBoardRoute,
  createTaskRoute,
  taskDetailsRoute,
  taskCommentsRoute,
  taskActivityRoute,
  workloadRoute,
  myTasksRoute,
  teamsRoute,
  profileRoute,
]);

export const router = createRouter({
  routeTree,
  defaultPreload: 'intent',
});