import { useState } from 'react';
import { Link, useNavigate, useRouterState } from '@tanstack/react-router';
import {
  BarChart3,
  CheckSquare,
  FolderKanban,
  LayoutDashboard,
  LogOut,
  Menu,
  PlusSquare,
  UserCircle,
  Users,
  X,
  KanbanSquare,
} from 'lucide-react';
import { useAuth, getHomePathForRole } from '../auth/AuthContext';
import { RoleBadge } from './Badges';
import { getInitials } from '../utils/format';

export function AppLayout({ children }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const routerState = useRouterState();
  const currentPath = routerState.location.pathname;
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const handleLogout = async () => {
    await logout();
    navigate({ to: '/login' });
  };

  const role = user?.role;
  const isAdmin = role === 'ADMIN';
  const isManager = role === 'PROJECT_MANAGER';

  const navItems = [
    {
      section: 'Overview',
      links: [
        { to: getHomePathForRole(role), label: 'Dashboard', icon: LayoutDashboard },
        { to: '/my-tasks', label: 'My Tasks', icon: CheckSquare },
      ],
    },
    {
      section: 'Workspace',
      links: [
        { to: '/projects', label: 'Projects', icon: FolderKanban },
        { to: '/tasks/board', label: 'Task Board', icon: KanbanSquare },
        ...(isAdmin || isManager
          ? [
              { to: '/projects/new', label: 'Create Project', icon: PlusSquare },
              { to: '/tasks/new', label: 'Create Task', icon: PlusSquare },
              { to: '/workload', label: 'Employee Workload', icon: BarChart3 },
            ]
          : [{ to: '/workload', label: 'My Workload', icon: BarChart3 }]),
      ],
    },
    ...(isAdmin
      ? [
          {
            section: 'Administration',
            links: [{ to: '/admin/users', label: 'User Management', icon: Users }],
          },
        ]
      : []),
    {
      section: 'Account',
      links: [{ to: '/profile', label: 'My Profile', icon: UserCircle }],
    },
  ];

  return (
    <div className="app-shell">
      <div
        className={`sidebar-backdrop ${sidebarOpen ? 'open' : ''}`}
        onClick={() => setSidebarOpen(false)}
      />

      <aside className={`sidebar ${sidebarOpen ? 'open' : ''}`}>
        <div className="sidebar-brand">
          <div className="brand-mark">TF</div>
          <div>
            <span className="brand-title">TaskFlow</span>
            <span className="brand-sub">Project Suite</span>
          </div>
          <button
            className="mobile-menu-btn"
            style={{ marginLeft: 'auto', color: '#fff', borderColor: 'rgba(255,255,255,0.2)' }}
            onClick={() => setSidebarOpen(false)}
            aria-label="Close navigation"
          >
            <X size={16} />
          </button>
        </div>

        <nav className="sidebar-nav">
          {navItems.map((group) => (
            <div key={group.section}>
              <div className="nav-section-label">{group.section}</div>
              {group.links.map((item) => {
                const Icon = item.icon;
                const isActive =
                  currentPath === item.to ||
                  (item.to !== '/' && currentPath.startsWith(item.to + '/') && item.to !== '/projects');
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    className={`nav-link ${isActive ? 'active' : ''}`}
                    onClick={() => setSidebarOpen(false)}
                  >
                    <Icon size={17} />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="sidebar-footer">
          <button className="nav-link" style={{ width: '100%', background: 'transparent', border: 'none', cursor: 'pointer' }} onClick={handleLogout}>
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
            <span className="topbar-title">TaskFlow Workspace</span>
          </div>

          <div className="topbar-right">
            <RoleBadge role={role} />
            <Link to="/profile" className="user-chip" style={{ textDecoration: 'none', color: 'inherit' }}>
              <div className="avatar">{getInitials(user?.fullName)}</div>
              <div style={{ lineHeight: 1.25 }}>
                <div style={{ fontSize: 13, fontWeight: 600 }}>{user?.fullName}</div>
                <div style={{ fontSize: 11, color: 'var(--color-text-muted)' }}>{user?.email}</div>
              </div>
            </Link>
          </div>
        </header>

        <main className="page-container">{children}</main>
      </div>
    </div>
  );
}
