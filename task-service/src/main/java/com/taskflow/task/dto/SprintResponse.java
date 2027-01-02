package com.taskflow.task.dto;

import com.taskflow.task.entity.SprintStatus;
import java.time.Instant;
import java.time.LocalDate;

public record SprintResponse(
        Long id,
        Long projectId,
        String name,
        String goal,
        LocalDate startDate,
        LocalDate endDate,
        SprintStatus status,
        long totalTasks,
        long todoTasks,
        long inProgressTasks,
        long reviewTasks,
        long completedTasks,
        Long createdBy,
        Instant createdAt,
        Instant updatedAt
) {}
