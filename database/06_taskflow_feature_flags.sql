-- ==============================================================================
-- TaskFlow: Feature Flags Table (Owned by Auth Service :8081)
-- Run this script in MySQL Workbench or CLI against `taskflow_auth`.
-- Safe to run multiple times (idempotent).
-- ==============================================================================

USE taskflow_auth;

CREATE TABLE IF NOT EXISTS feature_flags (
    code VARCHAR(64) NOT NULL,
    enabled TINYINT(1) NOT NULL DEFAULT 1,
    description VARCHAR(255) NOT NULL,
    updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    PRIMARY KEY (code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Starting ON/OFF switches for the whole TaskFlow app
INSERT INTO feature_flags (code, enabled, description) VALUES
    ('TEAM_GROUPING', 1, 'Enable or disable the Teams module for all users'),
    ('KANBAN_DRAG_DROP', 1, 'Enable or disable drag-and-drop on the Kanban Board'),
    ('OVERDUE_SCHEDULER', 1, 'Enable or disable automatic overdue task marking'),
    ('ACCESS_CONTROL_UI', 1, 'Enable or disable the Admin Access Control screen')
ON DUPLICATE KEY UPDATE
    description = VALUES(description);
