import { useState } from 'react';
import { Link, useNavigate, useRouterState } from '@tanstack/react-router';
import {
  BarChart3,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  FolderKanban,
  KanbanSquare,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  ShieldCheck,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import { useAuth, getHomePathForRole } from '../auth/AuthContext';
import { Breadcrumbs } from './Breadcrumbs';
import { NotificationBell } from './NotificationBell';
import { TableColumnEnhancer } from './TableColumnEnhancer';
import { getInitials } from '../utils/format';
import { guessTeamRoleFromJobTitle, ROLE_META } from '../utils/teamRoles';

const ICON_MAP = {
  LayoutDashboard,
  FolderKanban,
  KanbanSquare,
  CheckSquare,
  Users,
  UserCog,
  ShieldCheck,
  BarChart3,
  Settings,
};

function getTopbarTitle(path = '') {
  if (path.startsWith('/admin/dashboard')) return 'Dashboard';
  if (path.startsWith('/manager/dashboard')) return 'Dashboard';
  if (path.startsWith('/employee/dashboard')) return 'Dashboard';
  if (path.startsWith('/admin/access-control')) return 'Access Control';
  if (path.startsWith('/admin/users')) return 'Users';
  if (path.startsWith('/teams')) return 'Teams';
  if (path === '/projects/new') return 'Create Project';
  if (path.endsWith('/members')) return 'Project Members';
  if (path.endsWith('/sprints')) return 'Sprints & Backlog';
  if (path === '/tasks/board') return 'Tasks';
  if (path.endsWith('/board')) return 'Project Task Board';
  if (path.startsWith('/projects/')) return 'Project Details';
  if (path === '/projects') return 'Projects';
  if (path === '/tasks/new') return 'Create Task';
  if (path.endsWith('/comments')) return 'Task Comments';
  if (path.endsWith('/activity')) return 'Task Activity History';
  if (path.startsWith('/tasks/')) return 'Task Details';
  if (path.startsWith('/workload')) return 'Reports & Workload';
  if (path.startsWith('/my-tasks')) return 'My Tasks';
  if (path.startsWith('/profile')) return 'My Profile';
  return 'TaskFlow';
}

export function AppLayout({ children }) {
  const { user, access, menus, homeRoute, logout } = useAuth();
  const navigate = useNavigate();
  const routerState = useRouterState();
  const currentPath = routerState.location.pathname;
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  const handleLogout = async () => {
    await logout();
    navigate({ to: '/login' });
  };

  const role = user?.role;

  // Dynamic sidebar from MySQL metadata (falls back safely if menus failed to load)
  const navLinks =
    menus.length > 0
      ? menus.map((m) => ({
        to: m.path,
        label: m.label,
        icon: ICON_MAP[m.icon] || LayoutDashboard,
      }))
      : [
        { to: homeRoute || getHomePathForRole(role), label: 'Dashboard', icon: LayoutDashboard },
        { to: '/projects', label: 'Projects', icon: FolderKanban },
        { to: '/my-tasks', label: 'My Tasks', icon: CheckSquare },
      ];

  return (
    <div className={`app-shell ${sidebarCollapsed ? 'sidebar-collapsed' : ''}`}>
      <div
        className={`sidebar-backdrop ${sidebarOpen ? 'open' : ''}`}
        onClick={() => setSidebarOpen(false)}
      />

      <aside className={`sidebar ${sidebarOpen ? 'open' : ''}`}>
        <button
          type="button"
          className="sidebar-toggle-btn"
          onClick={() => setSidebarCollapsed((v) => !v)}
          title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {sidebarCollapsed ? <ChevronRight size={15} /> : <ChevronLeft size={15} />}
        </button>

        <div className="sidebar-brand">
          <img
            src="/taskflow-logo.svg"
            alt="TaskFlow"
            width="36"
            height="36"
            style={{ borderRadius: 10, display: 'block', flexShrink: 0, boxShadow: '0 6px 14px rgba(234, 88, 12, 0.24)' }}
          />
          <span className="brand-title">TaskFlow</span>
          <button
            className="mobile-menu-btn"
            style={{ marginLeft: 'auto' }}
            onClick={() => setSidebarOpen(false)}
            aria-label="Close navigation"
          >
            <X size={16} />
          </button>
        </div>

        <nav className="sidebar-nav">
          {navLinks.map((item) => {
            const Icon = item.icon;
            const isActive =
              currentPath === item.to ||
              (item.to === '/projects' &&
                currentPath.startsWith('/projects/') &&
                !currentPath.endsWith('/board')) ||
              (item.to === '/tasks/board' && currentPath.endsWith('/board'));
            return (
              <Link
                key={item.to}
                to={item.to}
                className={`nav-link ${isActive ? 'active' : ''}`}
                title={sidebarCollapsed ? item.label : undefined}
                onClick={() => setSidebarOpen(false)}
              >
                <Icon size={19} />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <button
              className="mobile-menu-btn"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation"
            >
              <Menu size={18} />
            </button>
            <span className="topbar-title">{getTopbarTitle(currentPath)}</span>
          </div>

          <div className="topbar-right">
            <NotificationBell />
            <span className="topbar-divider" aria-hidden="true" />
            <Link to="/profile" className="topbar-profile" title={`${user?.fullName || 'Profile'} — My Profile`}>
              <div className="avatar">{getInitials(user?.fullName)}</div>
              <div className="topbar-profile-meta">
                <span className="topbar-profile-name">{user?.fullName || 'Account'}</span>
                <span className="topbar-profile-role">
                  {user?.role === 'ADMIN'
                    ? 'Admin'
                    : (ROLE_META[access?.role]?.label || (user?.jobTitle ? ROLE_META[guessTeamRoleFromJobTitle(user.jobTitle)]?.label : 'Employee'))}
                </span>
              </div>
            </Link>
            <button
              type="button"
              className="icon-btn logout-btn"
              onClick={handleLogout}
              title="Sign Out"
              aria-label="Sign Out"
            >
              <LogOut size={17} />
            </button>
          </div>
        </header>

        <main className="page-container">
          <Breadcrumbs />
          {children}
        </main>
        <TableColumnEnhancer />
      </div>
    </div>
  );
}
