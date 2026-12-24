package com.taskflow.task.dto;

public record EmployeeWorkloadResponse(
        Long employeeId,
        String employeeName,
        String employeeEmail,
        String jobTitle,
        long totalAssignedTasks,
        long pendingTasks,
        long inProgressTasks,
        long inReviewTasks,
        long completedTasks,
        long overdueTasks
) {}
