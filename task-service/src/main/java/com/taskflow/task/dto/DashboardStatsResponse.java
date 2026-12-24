package com.taskflow.task.dto;

public record DashboardStatsResponse(
        long totalTasks,
        long pendingTasks,
        long inProgressTasks,
        long inReviewTasks,
        long completedTasks,
        long overdueTasks,
        long highPriorityActiveTasks,
        long criticalActiveTasks
) {}
