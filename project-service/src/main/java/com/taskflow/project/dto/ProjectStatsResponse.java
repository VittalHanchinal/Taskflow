package com.taskflow.project.dto;

public record ProjectStatsResponse(
        long totalProjects,
        long plannedProjects,
        long activeProjects,
        long onHoldProjects,
        long completedProjects,
        long cancelledProjects
) {}
