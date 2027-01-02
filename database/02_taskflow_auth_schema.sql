-- ==============================================================================
-- TaskFlow: Auth Service Complete Schema & RBAC Seed (taskflow_auth)
-- Includes:
--   - roles, permissions, role_permissions, user_permission_overrides
--   - users (with role_id FK), refresh_tokens, revoked_access_tokens
--   - user_action_tokens (email activation & forgot password)
--   - Seed for all 10 RBAC roles, 32 permissions, and default role mappings
-- Safe to run multiple times (idempotent).
-- ==============================================================================

USE taskflow_auth;

-- 1. Roles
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

-- 2. Permissions (Actions & Sidebar Menus)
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

-- 3. Role <-> Permission mapping
CREATE TABLE IF NOT EXISTS role_permissions (
    role_id BIGINT NOT NULL,
    permission_id BIGINT NOT NULL,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    PRIMARY KEY (role_id, permission_id),
    CONSTRAINT fk_role_perm_role FOREIGN KEY (role_id) REFERENCES roles (id) ON DELETE CASCADE,
    CONSTRAINT fk_role_perm_perm FOREIGN KEY (permission_id) REFERENCES permissions (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Users
CREATE TABLE IF NOT EXISTS users (
    id BIGINT NOT NULL AUTO_INCREMENT,
    first_name VARCHAR(80) NOT NULL,
    last_name VARCHAR(80) NOT NULL,
    email VARCHAR(160) NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    role VARCHAR(32) NOT NULL DEFAULT 'EMPLOYEE',
    role_id BIGINT NULL,
    job_title VARCHAR(120) NULL,
    phone VARCHAR(30) NULL,
    active TINYINT(1) NOT NULL DEFAULT 1,
    token_version INT NOT NULL DEFAULT 0,
    last_login_at DATETIME(6) NULL,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    PRIMARY KEY (id),
    CONSTRAINT uk_users_email UNIQUE (email),
    CONSTRAINT fk_users_role FOREIGN KEY (role_id) REFERENCES roles (id),
    CONSTRAINT chk_users_role CHECK (role IN ('ADMIN', 'PROJECT_MANAGER', 'EMPLOYEE')),
    INDEX idx_users_role_active (role, active),
    INDEX idx_users_name (first_name, last_name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. Per-user permission overrides (ALLOW / DENY)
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

-- 6. Refresh tokens (single active refresh token per user)
CREATE TABLE IF NOT EXISTS refresh_tokens (
    id BIGINT NOT NULL AUTO_INCREMENT,
    user_id BIGINT NOT NULL,
    token_hash VARCHAR(64) NOT NULL,
    expires_at DATETIME(6) NOT NULL,
    revoked TINYINT(1) NOT NULL DEFAULT 0,
    revoked_at DATETIME(6) NULL,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    PRIMARY KEY (id),
    CONSTRAINT uk_refresh_tokens_hash UNIQUE (token_hash),
    CONSTRAINT fk_refresh_tokens_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
    INDEX idx_refresh_tokens_user_revoked (user_id, revoked),
    INDEX idx_refresh_tokens_expires_at (expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 7. Revoked access tokens (immediate logout invalidation)
CREATE TABLE IF NOT EXISTS revoked_access_tokens (
    id BIGINT NOT NULL AUTO_INCREMENT,
    jti VARCHAR(64) NOT NULL,
    user_id BIGINT NOT NULL,
    expires_at DATETIME(6) NOT NULL,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    PRIMARY KEY (id),
    CONSTRAINT uk_revoked_access_jti UNIQUE (jti),
    CONSTRAINT fk_revoked_access_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
    INDEX idx_revoked_access_expires_at (expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 8. One-time action tokens (Email Account Activation & Forgot Password)
CREATE TABLE IF NOT EXISTS user_action_tokens (
    id BIGINT NOT NULL AUTO_INCREMENT,
    user_id BIGINT NOT NULL,
    token_hash VARCHAR(64) NOT NULL,
    purpose VARCHAR(32) NOT NULL,
    expires_at DATETIME(6) NOT NULL,
    used_at DATETIME(6) NULL,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    PRIMARY KEY (id),
    CONSTRAINT uq_user_action_tokens_hash UNIQUE (token_hash),
    CONSTRAINT fk_user_action_tokens_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
    CONSTRAINT chk_user_action_tokens_purpose CHECK (purpose IN ('ACTIVATE_ACCOUNT', 'RESET_PASSWORD')),
    INDEX idx_user_action_tokens_user_purpose (user_id, purpose),
    INDEX idx_user_action_tokens_expires (expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ==============================================================================
-- Seed Roles
-- ==============================================================================
INSERT INTO roles (code, display_name, home_route, is_system, active) VALUES
    ('ADMIN',           'Administrator',   '/admin/dashboard',    1, 1),
    ('PROJECT_MANAGER', 'Project Manager', '/manager/dashboard',  1, 1),
    ('EMPLOYEE',        'Employee',        '/employee/dashboard', 1, 1),
    ('MANAGER',         'Manager',         '/manager/dashboard',  1, 1),
    ('PRODUCT_OWNER',   'Product Owner',   '/manager/dashboard',  1, 1),
    ('SCRUM_MASTER',    'Scrum Master',    '/manager/dashboard',  1, 1),
    ('TEAM_LEAD',       'Team Lead',       '/manager/dashboard',  1, 1),
    ('DEVELOPER',       'Developer',       '/employee/dashboard', 1, 1),
    ('DESIGNER',        'UI/UX Designer',  '/employee/dashboard', 1, 1),
    ('TESTER',          'Tester (QA)',     '/employee/dashboard', 1, 1)
ON DUPLICATE KEY UPDATE
    display_name = VALUES(display_name),
    home_route = VALUES(home_route),
    is_system = VALUES(is_system),
    active = VALUES(active);

-- ==============================================================================
-- Seed Permissions
-- ==============================================================================
INSERT INTO permissions (code, module, type, label, route_path, icon, sort_order) VALUES
    ('ACCESS_MANAGE',         'ACCESS',   'ACTION', 'Manage Roles & Permissions', NULL,                   NULL,              1),
    ('USER_MANAGE',           'USERS',    'ACTION', 'Manage Users',               NULL,                   NULL,              2),
    ('PROJECT_VIEW',          'PROJECTS', 'ACTION', 'View Projects',              NULL,                   NULL,             10),
    ('PROJECT_CREATE',        'PROJECTS', 'ACTION', 'Create Project',             NULL,                   NULL,             11),
    ('PROJECT_EDIT',          'PROJECTS', 'ACTION', 'Edit Project',               NULL,                   NULL,             12),
    ('PROJECT_DELETE',        'PROJECTS', 'ACTION', 'Delete Project',             NULL,                   NULL,             13),
    ('PROJECT_ASSIGN_PM',     'PROJECTS', 'ACTION', 'Assign Project Manager',     NULL,                   NULL,             14),
    ('PROJECT_MEMBER_MANAGE', 'PROJECTS', 'ACTION', 'Manage Project Members',     NULL,                   NULL,             15),
    ('TEAM_VIEW',             'TEAMS',    'ACTION', 'View Teams',                 NULL,                   NULL,             20),
    ('TEAM_CREATE',           'TEAMS',    'ACTION', 'Create Team',                NULL,                   NULL,             21),
    ('TEAM_EDIT',             'TEAMS',    'ACTION', 'Edit Team',                  NULL,                   NULL,             22),
    ('TEAM_DELETE',           'TEAMS',    'ACTION', 'Delete Team',                NULL,                   NULL,             23),
    ('TEAM_ASSIGN_PROJECT',   'TEAMS',    'ACTION', 'Assign Team to Project',     NULL,                   NULL,             24),
    ('TASK_VIEW',             'TASKS',    'ACTION', 'View Tasks',                 NULL,                   NULL,             30),
    ('TASK_CREATE',           'TASKS',    'ACTION', 'Create Task',                NULL,                   NULL,             31),
    ('TASK_EDIT',             'TASKS',    'ACTION', 'Edit Task',                  NULL,                   NULL,             32),
    ('TASK_DELETE',           'TASKS',    'ACTION', 'Delete Task',                NULL,                   NULL,             33),
    ('TASK_UPDATE_STATUS',    'TASKS',    'ACTION', 'Update Task Status',         NULL,                   NULL,             34),
    ('TASK_APPROVE',          'TASKS',    'ACTION', 'Approve Task',               NULL,                   NULL,             35),
    ('TASK_REJECT',           'TASKS',    'ACTION', 'Reject Task',                NULL,                   NULL,             36),
    ('TASK_COMMENT',          'TASKS',    'ACTION', 'Add Task Comment',           NULL,                   NULL,             37),
    ('WORKLOAD_VIEW_SELF',    'REPORTS',  'ACTION', 'View My Workload',           NULL,                   NULL,             40),
    ('WORKLOAD_VIEW_TEAM',    'REPORTS',  'ACTION', 'View Team Workload',         NULL,                   NULL,             41),
    ('MENU_DASHBOARD',        'MENUS',    'MENU',   'Dashboard',                  '/employee/dashboard',  'LayoutDashboard', 101),
    ('MENU_PROJECTS',         'MENUS',    'MENU',   'Projects',                   '/projects',            'FolderKanban',    102),
    ('MENU_KANBAN',           'MENUS',    'MENU',   'Tasks',                      '/tasks/board',         'KanbanSquare',    103),
    ('MENU_MY_TASKS',         'MENUS',    'MENU',   'My Tasks',                   '/my-tasks',            'CheckSquare',     104),
    ('MENU_TEAMS',            'MENUS',    'MENU',   'Teams',                      '/teams',               'Users',           105),
    ('MENU_USERS',            'MENUS',    'MENU',   'Users',                      '/admin/users',         'UserCog',         106),
    ('MENU_ACCESS_CONTROL',   'MENUS',    'MENU',   'Access Control',             '/admin/access-control','ShieldCheck',     107),
    ('MENU_WORKLOAD',         'MENUS',    'MENU',   'Reports',                    '/workload',            'BarChart3',       108),
    ('MENU_PROFILE',          'MENUS',    'MENU',   'Settings',                   '/profile',             'Settings',        109)
ON DUPLICATE KEY UPDATE
    module = VALUES(module),
    type = VALUES(type),
    label = VALUES(label),
    route_path = VALUES(route_path),
    icon = VALUES(icon),
    sort_order = VALUES(sort_order);

-- ==============================================================================
-- Seed Default Role <-> Permission Mappings
-- ==============================================================================

-- ADMIN gets all permissions
INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r CROSS JOIN permissions p WHERE r.code = 'ADMIN';

-- PROJECT_MANAGER (legacy fallback)
INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r
JOIN permissions p ON p.code IN (
    'PROJECT_VIEW', 'PROJECT_CREATE', 'PROJECT_EDIT', 'PROJECT_MEMBER_MANAGE',
    'TEAM_VIEW', 'TEAM_CREATE', 'TEAM_EDIT', 'TEAM_ASSIGN_PROJECT',
    'TASK_VIEW', 'TASK_CREATE', 'TASK_EDIT', 'TASK_UPDATE_STATUS',
    'TASK_APPROVE', 'TASK_REJECT', 'TASK_COMMENT',
    'WORKLOAD_VIEW_SELF', 'WORKLOAD_VIEW_TEAM',
    'MENU_DASHBOARD', 'MENU_PROJECTS', 'MENU_KANBAN', 'MENU_MY_TASKS',
    'MENU_TEAMS', 'MENU_WORKLOAD', 'MENU_PROFILE'
) WHERE r.code = 'PROJECT_MANAGER';

-- MANAGER
INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r
JOIN permissions p ON p.code IN (
    'PROJECT_VIEW', 'PROJECT_EDIT', 'PROJECT_MEMBER_MANAGE',
    'TEAM_VIEW', 'TEAM_ASSIGN_PROJECT',
    'TASK_VIEW', 'TASK_CREATE', 'TASK_EDIT', 'TASK_DELETE', 'TASK_UPDATE_STATUS',
    'TASK_APPROVE', 'TASK_REJECT', 'TASK_COMMENT',
    'WORKLOAD_VIEW_SELF', 'WORKLOAD_VIEW_TEAM',
    'MENU_DASHBOARD', 'MENU_PROJECTS', 'MENU_KANBAN', 'MENU_MY_TASKS',
    'MENU_TEAMS', 'MENU_WORKLOAD', 'MENU_PROFILE'
) WHERE r.code = 'MANAGER';

-- PRODUCT_OWNER
INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r
JOIN permissions p ON p.code IN (
    'PROJECT_VIEW', 'PROJECT_EDIT', 'TEAM_VIEW',
    'TASK_VIEW', 'TASK_CREATE', 'TASK_EDIT', 'TASK_UPDATE_STATUS',
    'TASK_APPROVE', 'TASK_REJECT', 'TASK_COMMENT',
    'WORKLOAD_VIEW_SELF', 'WORKLOAD_VIEW_TEAM',
    'MENU_DASHBOARD', 'MENU_PROJECTS', 'MENU_KANBAN', 'MENU_MY_TASKS',
    'MENU_TEAMS', 'MENU_WORKLOAD', 'MENU_PROFILE'
) WHERE r.code = 'PRODUCT_OWNER';

-- SCRUM_MASTER
INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r
JOIN permissions p ON p.code IN (
    'PROJECT_VIEW', 'TEAM_VIEW',
    'TASK_VIEW', 'TASK_CREATE', 'TASK_EDIT', 'TASK_UPDATE_STATUS', 'TASK_COMMENT',
    'WORKLOAD_VIEW_SELF', 'WORKLOAD_VIEW_TEAM',
    'MENU_DASHBOARD', 'MENU_PROJECTS', 'MENU_KANBAN', 'MENU_MY_TASKS',
    'MENU_TEAMS', 'MENU_WORKLOAD', 'MENU_PROFILE'
) WHERE r.code = 'SCRUM_MASTER';

-- TEAM_LEAD
INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r
JOIN permissions p ON p.code IN (
    'PROJECT_VIEW', 'TEAM_VIEW',
    'TASK_VIEW', 'TASK_CREATE', 'TASK_EDIT', 'TASK_UPDATE_STATUS',
    'TASK_APPROVE', 'TASK_REJECT', 'TASK_COMMENT',
    'WORKLOAD_VIEW_SELF', 'WORKLOAD_VIEW_TEAM',
    'MENU_DASHBOARD', 'MENU_PROJECTS', 'MENU_KANBAN', 'MENU_MY_TASKS',
    'MENU_TEAMS', 'MENU_WORKLOAD', 'MENU_PROFILE'
) WHERE r.code = 'TEAM_LEAD';

-- EMPLOYEE (legacy fallback), DEVELOPER, DESIGNER
INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r
JOIN permissions p ON p.code IN (
    'PROJECT_VIEW', 'TEAM_VIEW',
    'TASK_VIEW', 'TASK_UPDATE_STATUS', 'TASK_COMMENT',
    'WORKLOAD_VIEW_SELF',
    'MENU_DASHBOARD', 'MENU_PROJECTS', 'MENU_KANBAN', 'MENU_MY_TASKS',
    'MENU_TEAMS', 'MENU_WORKLOAD', 'MENU_PROFILE'
) WHERE r.code IN ('EMPLOYEE', 'DEVELOPER', 'DESIGNER');

-- TESTER (QA) — includes TASK_APPROVE & TASK_REJECT to pass/fail testing
INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r
JOIN permissions p ON p.code IN (
    'PROJECT_VIEW', 'TEAM_VIEW',
    'TASK_VIEW', 'TASK_UPDATE_STATUS', 'TASK_APPROVE', 'TASK_REJECT', 'TASK_COMMENT',
    'WORKLOAD_VIEW_SELF',
    'MENU_DASHBOARD', 'MENU_PROJECTS', 'MENU_KANBAN', 'MENU_MY_TASKS',
    'MENU_TEAMS', 'MENU_WORKLOAD', 'MENU_PROFILE'
) WHERE r.code = 'TESTER';
