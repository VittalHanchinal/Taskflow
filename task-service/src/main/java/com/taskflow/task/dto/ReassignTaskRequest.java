package com.taskflow.task.dto;

import jakarta.validation.constraints.NotNull;

public record ReassignTaskRequest(
        @NotNull(message = "Assignee ID is required")
        Long assigneeId
) {}
