-- ==============================================================================
-- TaskFlow: Metadata-Driven RBAC Tables (Owned by Auth Service :8081)
-- Creates: roles, permissions, role_permissions, user_permission_overrides
-- Safely adds: users.role_id (keeps existing users.role column intact)
-- Safe to run multiple times (idempotent).
-- ==============================================================================

USE taskflow_auth;

-- 1. Roles table (ADMIN, PROJECT_MANAGER, EMPLOYEE, or future custom roles)
CREATE TABLE IF NOT EXISTS roles (
    id BIGINT NOT NULL AUTO_INCREMENT,
    code VARCHAR(40) NOT NULL,
    display_name VARCHAR(80) NOT NULL,
    home_route VARCHAR(120) NOT NULL DEFAULT '/employee/dashboard',
    is_system TINYINT(1) NOT NULL DEFAULT 0,
    active TINYINT(1) NOT NULL DEFAULT 1,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    PRIMARY KEY (id),
    CONSTRAINT uk_roles_code UNIQUE (code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Permissions table (Actions, Sidebar Menus, and Features)
CREATE TABLE IF NOT EXISTS permissions (
    id BIGINT NOT NULL AUTO_INCREMENT,
    code VARCHAR(80) NOT NULL,
    module VARCHAR(40) NOT NULL,
    type VARCHAR(16) NOT NULL,
    label VARCHAR(100) NOT NULL,
    route_path VARCHAR(120) NULL,
    icon VARCHAR(50) NULL,
    sort_order INT NOT NULL DEFAULT 0,
    active TINYINT(1) NOT NULL DEFAULT 1,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    PRIMARY KEY (id),
    CONSTRAINT uk_permissions_code UNIQUE (code),
    CONSTRAINT chk_permissions_type CHECK (type IN ('ACTION', 'MENU', 'FEATURE')),
    INDEX idx_permissions_module_type (module, type)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Role <-> Permission checkbox matrix
CREATE TABLE IF NOT EXISTS role_permissions (
    role_id BIGINT NOT NULL,
    permission_id BIGINT NOT NULL,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    PRIMARY KEY (role_id, permission_id),
    CONSTRAINT fk_role_perm_role FOREIGN KEY (role_id) REFERENCES roles (id) ON DELETE CASCADE,
    CONSTRAINT fk_role_perm_perm FOREIGN KEY (permission_id) REFERENCES permissions (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. One-person special exceptions (ALLOW or DENY for a single user)
CREATE TABLE IF NOT EXISTS user_permission_overrides (
    id BIGINT NOT NULL AUTO_INCREMENT,
    user_id BIGINT NOT NULL,
    permission_id BIGINT NOT NULL,
    effect VARCHAR(8) NOT NULL,
    reason VARCHAR(255) NULL,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    PRIMARY KEY (id),
    CONSTRAINT uk_user_perm_override UNIQUE (user_id, permission_id),
    CONSTRAINT chk_override_effect CHECK (effect IN ('ALLOW', 'DENY')),
    CONSTRAINT fk_override_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
    CONSTRAINT fk_override_perm FOREIGN KEY (permission_id) REFERENCES permissions (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ==============================================================================
-- Seed Roles (existing 3 TaskFlow roles)
-- ==============================================================================
INSERT INTO roles (code, display_name, home_route, is_system, active) VALUES
    ('ADMIN', 'Administrator', '/admin/dashboard', 1, 1),
    ('PROJECT_MANAGER', 'Project Manager', '/manager/dashboard', 1, 1),
    ('EMPLOYEE', 'Employee', '/employee/dashboard', 1, 1)
ON DUPLICATE KEY UPDATE
    display_name = VALUES(display_name),
    home_route = VALUES(home_route),
    is_system = VALUES(is_system);

-- ==============================================================================
-- Seed Permissions (Actions + Sidebar Menus matching AppLayout.jsx)
-- ==============================================================================
INSERT INTO permissions (code, module, type, label, route_path, icon, sort_order) VALUES
    -- Security / Admin
    ('ACCESS_MANAGE',         'ACCESS',   'ACTION', 'Manage Roles & Permissions', NULL,                   NULL,              1),
    ('USER_MANAGE',           'USERS',    'ACTION', 'Manage Users',               NULL,                   NULL,              2),

    -- Projects
    ('PROJECT_VIEW',          'PROJECTS', 'ACTION', 'View Projects',              NULL,                   NULL,             10),
    ('PROJECT_CREATE',        'PROJECTS', 'ACTION', 'Create Project',             NULL,                   NULL,             11),
    ('PROJECT_EDIT',          'PROJECTS', 'ACTION', 'Edit Project',               NULL,                   NULL,             12),
    ('PROJECT_DELETE',        'PROJECTS', 'ACTION', 'Delete Project',             NULL,                   NULL,             13),
    ('PROJECT_ASSIGN_PM',     'PROJECTS', 'ACTION', 'Assign Project Manager',     NULL,                   NULL,             14),
    ('PROJECT_MEMBER_MANAGE', 'PROJECTS', 'ACTION', 'Manage Project Members',     NULL,                   NULL,             15),

    -- Teams
    ('TEAM_VIEW',             'TEAMS',    'ACTION', 'View Teams',                 NULL,                   NULL,             20),
    ('TEAM_CREATE',           'TEAMS',    'ACTION', 'Create Team',                NULL,                   NULL,             21),
    ('TEAM_EDIT',             'TEAMS',    'ACTION', 'Edit Team',                  NULL,                   NULL,             22),
    ('TEAM_DELETE',           'TEAMS',    'ACTION', 'Delete Team',                NULL,                   NULL,             23),
    ('TEAM_ASSIGN_PROJECT',   'TEAMS',    'ACTION', 'Assign Team to Project',     NULL,                   NULL,             24),

    -- Tasks
    ('TASK_VIEW',             'TASKS',    'ACTION', 'View Tasks',                 NULL,                   NULL,             30),
    ('TASK_CREATE',           'TASKS',    'ACTION', 'Create Task',                NULL,                   NULL,             31),
    ('TASK_EDIT',             'TASKS',    'ACTION', 'Edit Task',                  NULL,                   NULL,             32),
    ('TASK_DELETE',           'TASKS',    'ACTION', 'Delete Task',                NULL,                   NULL,             33),
    ('TASK_UPDATE_STATUS',    'TASKS',    'ACTION', 'Update Task Status',         NULL,                   NULL,             34),
    ('TASK_APPROVE',          'TASKS',    'ACTION', 'Approve Task',               NULL,                   NULL,             35),
    ('TASK_REJECT',           'TASKS',    'ACTION', 'Reject Task',                NULL,                   NULL,             36),
    ('TASK_COMMENT',          'TASKS',    'ACTION', 'Add Task Comment',           NULL,                   NULL,             37),

    -- Reports / Workload
    ('WORKLOAD_VIEW_SELF',    'REPORTS',  'ACTION', 'View My Workload',           NULL,                   NULL,             40),
    ('WORKLOAD_VIEW_TEAM',    'REPORTS',  'ACTION', 'View Team Workload',         NULL,                   NULL,             41),

    -- Sidebar Menus (route_path + Lucide icon name from AppLayout.jsx)
    ('MENU_DASHBOARD',        'MENUS',    'MENU',   'Dashboard',                  '/employee/dashboard',  'LayoutDashboard', 101),
    ('MENU_PROJECTS',         'MENUS',    'MENU',   'Projects',                   '/projects',            'FolderKanban',    102),
    ('MENU_KANBAN',           'MENUS',    'MENU',   'Kanban Board',               '/tasks/board',         'KanbanSquare',    103),
    ('MENU_MY_TASKS',         'MENUS',    'MENU',   'My Tasks',                   '/my-tasks',            'CheckSquare',     104),
    ('MENU_TEAMS',            'MENUS',    'MENU',   'Teams',                      '/teams',               'Users',           105),
    ('MENU_USERS',            'MENUS',    'MENU',   'Users',                      '/admin/users',         'UserCog',         106),
    ('MENU_ACCESS_CONTROL',   'MENUS',    'MENU',   'Access Control',             '/admin/access-control','ShieldCheck',     107),
    ('MENU_WORKLOAD',         'MENUS',    'MENU',   'Reports',                    '/workload',            'BarChart3',       108)
ON DUPLICATE KEY UPDATE
    module = VALUES(module),
    type = VALUES(type),
    label = VALUES(label),
    route_path = VALUES(route_path),
    icon = VALUES(icon),
    sort_order = VALUES(sort_order);

-- ==============================================================================
-- Seed Default Role -> Permission Checkboxes
-- ==============================================================================

-- ADMIN gets ALL permissions
INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
CROSS JOIN permissions p
WHERE r.code = 'ADMIN';

-- PROJECT_MANAGER permissions
INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
JOIN permissions p ON p.code IN (
    'PROJECT_VIEW', 'PROJECT_CREATE', 'PROJECT_EDIT', 'PROJECT_MEMBER_MANAGE',
    'TEAM_VIEW', 'TEAM_CREATE', 'TEAM_EDIT', 'TEAM_ASSIGN_PROJECT',
    'TASK_VIEW', 'TASK_CREATE', 'TASK_EDIT', 'TASK_UPDATE_STATUS',
    'TASK_APPROVE', 'TASK_REJECT', 'TASK_COMMENT',
    'WORKLOAD_VIEW_SELF', 'WORKLOAD_VIEW_TEAM',
    'MENU_DASHBOARD', 'MENU_PROJECTS', 'MENU_KANBAN', 'MENU_MY_TASKS',
    'MENU_TEAMS', 'MENU_WORKLOAD', 'MENU_PROFILE'
)
WHERE r.code = 'PROJECT_MANAGER';

-- EMPLOYEE permissions
INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
JOIN permissions p ON p.code IN (
    'PROJECT_VIEW',
    'TEAM_VIEW',
    'TASK_VIEW', 'TASK_UPDATE_STATUS', 'TASK_COMMENT',
    'WORKLOAD_VIEW_SELF',
    'MENU_DASHBOARD', 'MENU_PROJECTS', 'MENU_KANBAN', 'MENU_MY_TASKS',
    'MENU_TEAMS', 'MENU_WORKLOAD', 'MENU_PROFILE'
)
WHERE r.code = 'EMPLOYEE';

-- ==============================================================================
-- Backward-compatible link: add users.role_id -> roles.id (keeps users.role)
-- Note: Drop chk_users_role CHECK constraint later when adding custom roles.
-- ==============================================================================
SET @col_exists := (
    SELECT COUNT(*)
    FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = 'taskflow_auth'
      AND TABLE_NAME = 'users'
      AND COLUMN_NAME = 'role_id'
);
SET @sql_add_col := IF(
    @col_exists = 0,
    'ALTER TABLE users ADD COLUMN role_id BIGINT NULL AFTER role',
    'SELECT ''users.role_id already exists'''
);
PREPARE stmt FROM @sql_add_col;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- Backfill role_id for all existing users
UPDATE users u
JOIN roles r ON r.code = u.role
SET u.role_id = r.id
WHERE u.role_id IS NULL;

-- Add foreign key if it does not exist yet
SET @fk_exists := (
    SELECT COUNT(*)
    FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS
    WHERE TABLE_SCHEMA = 'taskflow_auth'
      AND TABLE_NAME = 'users'
      AND CONSTRAINT_NAME = 'fk_users_role'
      AND CONSTRAINT_TYPE = 'FOREIGN KEY'
);
SET @sql_add_fk := IF(
    @fk_exists = 0,
    'ALTER TABLE users ADD CONSTRAINT fk_users_role FOREIGN KEY (role_id) REFERENCES roles (id)',
    'SELECT ''fk_users_role already exists'''
);
PREPARE stmt FROM @sql_add_fk;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
