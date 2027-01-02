package com.taskflow.project.dto;

import com.taskflow.project.entity.ProjectStatus;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;

public record ProjectResponse(
        Long id,
        String projectCode,
        String name,
        String description,
        LocalDate startDate,
        LocalDate endDate,
        ProjectStatus status,
        Long managerId,
        String managerName,
        String managerEmail,
        long memberCount,
        int totalTasks,
        int activeTasks,
        int completedTasks,
        BigDecimal completionPercentage,
        Long createdBy,
        Long updatedBy,
        Instant createdAt,
        Instant updatedAt,
        long teamCount
) {}
