package com.taskflow.project.dto;

import jakarta.validation.constraints.Min;

public record TaskSummarySyncRequest(
        @Min(0) int totalTasks,
        @Min(0) int activeTasks,
        @Min(0) int completedTasks
) {}
