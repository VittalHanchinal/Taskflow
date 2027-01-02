package com.taskflow.project.dto;

import java.time.Instant;

public record AssignedProjectSummary(
        Long projectId,
        String projectCode,
        String projectName,
        String status,
        Instant assignedAt
) {}
