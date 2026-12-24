-- ==============================================================================
-- TaskFlow: Create Isolated Microservice Databases
-- Run this script once in MySQL Workbench or mysql CLI as a privileged user.
-- ==============================================================================

CREATE DATABASE IF NOT EXISTS taskflow_auth
    CHARACTER SET utf8mb4
    COLLATE utf8mb4_unicode_ci;

CREATE DATABASE IF NOT EXISTS taskflow_projects
    CHARACTER SET utf8mb4
    COLLATE utf8mb4_unicode_ci;

CREATE DATABASE IF NOT EXISTS taskflow_tasks
    CHARACTER SET utf8mb4
    COLLATE utf8mb4_unicode_ci;

-- Optional dedicated least-privilege local database users (recommended):
-- CREATE USER IF NOT EXISTS 'taskflow_auth_user'@'localhost' IDENTIFIED BY 'CHANGE_ME';
-- GRANT ALL PRIVILEGES ON taskflow_auth.* TO 'taskflow_auth_user'@'localhost';
--
-- CREATE USER IF NOT EXISTS 'taskflow_proj_user'@'localhost' IDENTIFIED BY 'CHANGE_ME';
-- GRANT ALL PRIVILEGES ON taskflow_projects.* TO 'taskflow_proj_user'@'localhost';
--
-- CREATE USER IF NOT EXISTS 'taskflow_task_user'@'localhost' IDENTIFIED BY 'CHANGE_ME';
-- GRANT ALL PRIVILEGES ON taskflow_tasks.* TO 'taskflow_task_user'@'localhost';
-- FLUSH PRIVILEGES;
