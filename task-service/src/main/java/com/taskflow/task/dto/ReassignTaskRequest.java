package com.taskflow.task.dto;

public record ReassignTaskRequest(
        // Nullable: null moves the task back to the Unassigned pool
        Long assigneeId
) {}
