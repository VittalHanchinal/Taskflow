package com.taskflow.auth.dto;

public record UserStatsResponse(
        long totalUsers,
        long activeUsers,
        long inactiveUsers,
        long admins,
        long projectManagers,
        long employees
) {}
