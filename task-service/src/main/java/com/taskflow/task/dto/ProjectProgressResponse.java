package com.taskflow.task.dto;

import java.math.BigDecimal;

public record ProjectProgressResponse(
        Long projectId,
        long totalTasks,
        long todoTasks,
        long inProgressTasks,
        long inReviewTasks,
        long completedTasks,
        long overdueTasks,
        BigDecimal completionPercentage
) {}
