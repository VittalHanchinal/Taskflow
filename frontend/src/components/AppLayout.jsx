import { useState } from 'react';
import { Link, useNavigate, useRouterState } from '@tanstack/react-router';
import {
  BarChart3,
  Bell,
  Calendar,
  CheckSquare,
  FolderKanban,
  KanbanSquare,
  LayoutDashboard,
  LogOut,
  Menu,
  Plus,
  Settings,
  ShieldCheck,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import { useAuth, getHomePathForRole } from '../auth/AuthContext';
import { RoleBadge } from './Badges';
import { getInitials } from '../utils/format';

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
  if (path.startsWith('/admin/dashboard')) return 'Admin Dashboard';
  if (path.startsWith('/manager/dashboard')) return 'Project Manager Dashboard';
  if (path.startsWith('/employee/dashboard')) return 'Employee Dashboard';
  if (path.startsWith('/admin/access-control')) return 'Access Control';
  if (path.startsWith('/admin/users')) return 'Users';
  if (path.startsWith('/teams')) return 'Teams';
  if (path === '/projects/new') return 'Create Project';
  if (path.endsWith('/members')) return 'Project Members';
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
  const { user, menus, homeRoute, hasPermission, logout } = useAuth();
  const navigate = useNavigate();
  const routerState = useRouterState();
  const currentPath = routerState.location.pathname;
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const handleLogout = async () => {
    await logout();
    navigate({ to: '/login' });
  };

  const role = user?.role;
  const canCreate = hasPermission('TASK_CREATE');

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
    <div className="app-shell">
      <div
        className={`sidebar-backdrop ${sidebarOpen ? 'open' : ''}`}
        onClick={() => setSidebarOpen(false)}
      />

      <aside className={`sidebar ${sidebarOpen ? 'open' : ''}`}>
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

        <div className="sidebar-cta">
          <Link
            to={canCreate ? '/tasks/new' : '/my-tasks'}
            className="btn btn-primary btn-block"
            onClick={() => setSidebarOpen(false)}
          >
            <Plus size={16} />
            <span>{canCreate ? 'New Task' : 'My Tasks'}</span>
          </Link>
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
                onClick={() => setSidebarOpen(false)}
              >
                <Icon size={18} />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          <button
            className="nav-link"
            style={{ width: '100%', background: 'transparent', border: 'none', cursor: 'pointer' }}
            onClick={handleLogout}
          >
            <LogOut size={17} />
            <span>Sign Out</span>
          </button>
        </div>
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
            <RoleBadge role={role} />
            <Link to="/tasks/board" className="btn btn-secondary btn-sm">
              <Calendar size={14} /> Schedule
            </Link>
            <Link to="/my-tasks" className="icon-btn" title="View tasks">
              <Bell size={17} />
              <span className="notif-dot" />
            </Link>
            <Link to="/profile" style={{ textDecoration: 'none' }} title={user?.fullName}>
              <div className="avatar">{getInitials(user?.fullName)}</div>
            </Link>
          </div>
        </header>

        <main className="page-container">{children}</main>
      </div>
    </div>
  );
}
