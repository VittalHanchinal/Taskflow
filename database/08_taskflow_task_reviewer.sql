-- ==============================================================================
-- TaskFlow: Self-Pick (Unassigned Pool) + Explicit Reviewer Migration
-- Database: taskflow_tasks (Owned by Task Service :8083)
-- 1. Allows tasks.assignee_id to be NULL (Unassigned task pool)
-- 2. Adds tasks.reviewer_id (defaults existing tasks to created_by)
-- 3. Allows overdue_notifications.assignee_id to be NULL for safety
-- Safe to run multiple times (idempotent).
-- ==============================================================================

USE taskflow_tasks;

-- 1. Allow unassigned tasks in TODO pool
ALTER TABLE tasks MODIFY COLUMN assignee_id BIGINT NULL;

-- 2. Allow null assignee_id in overdue_notifications (safe guard)
ALTER TABLE overdue_notifications MODIFY COLUMN assignee_id BIGINT NULL;

-- 3. Add reviewer_id column if missing
SET @col_exists := (
    SELECT COUNT(*)
    FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = 'taskflow_tasks'
      AND TABLE_NAME = 'tasks'
      AND COLUMN_NAME = 'reviewer_id'
);
SET @sql_add_col := IF(
    @col_exists = 0,
    'ALTER TABLE tasks ADD COLUMN reviewer_id BIGINT NULL AFTER assignee_id',
    'SELECT ''tasks.reviewer_id already exists'''
);
PREPARE stmt FROM @sql_add_col;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- 4. Backfill reviewer_id for existing tasks (default to creator / manager)
UPDATE tasks
SET reviewer_id = created_by
WHERE reviewer_id IS NULL;

-- 5. Add index on reviewer_id if missing
SET @idx_exists := (
    SELECT COUNT(*)
    FROM INFORMATION_SCHEMA.STATISTICS
    WHERE TABLE_SCHEMA = 'taskflow_tasks'
      AND TABLE_NAME = 'tasks'
      AND INDEX_NAME = 'idx_tasks_reviewer_status'
);
SET @sql_add_idx := IF(
    @idx_exists = 0,
    'CREATE INDEX idx_tasks_reviewer_status ON tasks (reviewer_id, status)',
    'SELECT ''idx_tasks_reviewer_status already exists'''
);
PREPARE stmt FROM @sql_add_idx;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
