-- ==============================================================================
-- TaskFlow: Task Service Complete Schema (taskflow_tasks)
-- Includes:
--   - sprints
--   - tasks (with parent_task_id, sprint_id, reviewer_id, QA_TESTING workflow)
--   - task_comments, task_activity_logs
--   - overdue_notifications, task_notifications
-- Safe to run multiple times (idempotent).
-- ==============================================================================

USE taskflow_tasks;

-- 1. Sprints
CREATE TABLE IF NOT EXISTS sprints (
    id BIGINT NOT NULL AUTO_INCREMENT,
    project_id BIGINT NOT NULL,
    name VARCHAR(120) NOT NULL,
    goal VARCHAR(500) NULL,
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    status VARCHAR(24) NOT NULL DEFAULT 'PLANNED',
    created_by BIGINT NOT NULL,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    PRIMARY KEY (id),
    CONSTRAINT chk_sprints_dates CHECK (end_date >= start_date),
    CONSTRAINT chk_sprints_status CHECK (status IN ('PLANNED', 'ACTIVE', 'COMPLETED')),
    INDEX idx_sprints_project_status (project_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Tasks
CREATE TABLE IF NOT EXISTS tasks (
    id BIGINT NOT NULL AUTO_INCREMENT,
    task_key VARCHAR(32) NOT NULL,
    project_id BIGINT NOT NULL,
    parent_task_id BIGINT NULL,
    sprint_id BIGINT NULL,
    title VARCHAR(180) NOT NULL,
    description TEXT NULL,
    assignee_id BIGINT NULL,
    reviewer_id BIGINT NULL,
    created_by BIGINT NOT NULL,
    updated_by BIGINT NOT NULL,
    priority VARCHAR(16) NOT NULL DEFAULT 'MEDIUM',
    status VARCHAR(24) NOT NULL DEFAULT 'TODO',
    start_date DATE NOT NULL,
    due_date DATE NOT NULL,
    submitted_at DATETIME(6) NULL,
    completed_at DATETIME(6) NULL,
    last_rejection_reason TEXT NULL,
    is_overdue TINYINT(1) NOT NULL DEFAULT 0,
    overdue_detected_at DATETIME(6) NULL,
    version BIGINT NOT NULL DEFAULT 0,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    PRIMARY KEY (id),
    CONSTRAINT uk_tasks_key UNIQUE (task_key),
    CONSTRAINT fk_tasks_parent_task FOREIGN KEY (parent_task_id) REFERENCES tasks (id) ON DELETE SET NULL,
    CONSTRAINT fk_tasks_sprint FOREIGN KEY (sprint_id) REFERENCES sprints (id) ON DELETE SET NULL,
    CONSTRAINT chk_tasks_dates CHECK (due_date >= start_date),
    CONSTRAINT chk_tasks_priority CHECK (priority IN ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')),
    CONSTRAINT chk_tasks_status CHECK (status IN ('TODO', 'IN_PROGRESS', 'IN_REVIEW', 'QA_TESTING', 'COMPLETED')),
    INDEX idx_tasks_project_status (project_id, status),
    INDEX idx_tasks_assignee_status (assignee_id, status),
    INDEX idx_tasks_due_status_overdue (due_date, status, is_overdue),
    INDEX idx_tasks_priority (priority),
    INDEX idx_tasks_reviewer_status (reviewer_id, status),
    INDEX idx_tasks_parent_task_id (parent_task_id),
    INDEX idx_tasks_sprint (sprint_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Task Comments
CREATE TABLE IF NOT EXISTS task_comments (
    id BIGINT NOT NULL AUTO_INCREMENT,
    task_id BIGINT NOT NULL,
    author_id BIGINT NOT NULL,
    content TEXT NOT NULL,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    PRIMARY KEY (id),
    CONSTRAINT fk_task_comments_task FOREIGN KEY (task_id) REFERENCES tasks (id) ON DELETE CASCADE,
    INDEX idx_task_comments_task_created (task_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Task Activity Logs
CREATE TABLE IF NOT EXISTS task_activity_logs (
    id BIGINT NOT NULL AUTO_INCREMENT,
    task_id BIGINT NOT NULL,
    activity_type VARCHAR(48) NOT NULL,
    field_name VARCHAR(64) NULL,
    old_value VARCHAR(500) NULL,
    new_value VARCHAR(500) NULL,
    comment TEXT NULL,
    performed_by BIGINT NOT NULL,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    PRIMARY KEY (id),
    CONSTRAINT fk_task_activity_task FOREIGN KEY (task_id) REFERENCES tasks (id) ON DELETE CASCADE,
    INDEX idx_task_activity_task_created (task_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. Overdue Notification Deduplication
CREATE TABLE IF NOT EXISTS overdue_notifications (
    id BIGINT NOT NULL AUTO_INCREMENT,
    task_id BIGINT NOT NULL,
    assignee_id BIGINT NULL,
    project_id BIGINT NOT NULL,
    due_date DATE NOT NULL,
    notified_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    PRIMARY KEY (id),
    CONSTRAINT uk_overdue_task_due_date UNIQUE (task_id, due_date),
    CONSTRAINT fk_overdue_notifications_task FOREIGN KEY (task_id) REFERENCES tasks (id) ON DELETE CASCADE,
    INDEX idx_overdue_assignee (assignee_id),
    INDEX idx_overdue_project (project_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. In-App Notification Bell Inbox
CREATE TABLE IF NOT EXISTS task_notifications (
    id BIGINT NOT NULL AUTO_INCREMENT,
    user_id BIGINT NOT NULL,
    task_id BIGINT NULL,
    type VARCHAR(40) NOT NULL,
    title VARCHAR(180) NOT NULL,
    message VARCHAR(500) NOT NULL,
    is_read TINYINT(1) NOT NULL DEFAULT 0,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    PRIMARY KEY (id),
    CONSTRAINT fk_task_notifications_task FOREIGN KEY (task_id) REFERENCES tasks (id) ON DELETE CASCADE,
    INDEX idx_task_notifications_user_read_created (user_id, is_read, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
