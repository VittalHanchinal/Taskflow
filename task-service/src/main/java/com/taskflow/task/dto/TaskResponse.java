package com.taskflow.task.dto;

import com.taskflow.task.entity.TaskPriority;
import com.taskflow.task.entity.TaskStatus;
import java.time.Instant;
import java.time.LocalDate;

public record TaskResponse(
                Long id,
                String taskKey,
                Long projectId,
                String projectName,
                String title,
                String description,
                Long assigneeId,
                String assigneeName,
                String assigneeEmail,
                Long reviewerId,
                String reviewerName,
                Long createdBy,
                String createdByName,
                Long updatedBy,
                TaskPriority priority,
                TaskStatus status,
                LocalDate startDate,
                LocalDate dueDate,
                Instant submittedAt,
                Instant completedAt,
                String lastRejectionReason,
                boolean overdue,
                Instant overdueDetectedAt,
                Instant createdAt,
                Instant updatedAt,
                Long parentTaskId,
                long subtaskCount,
                Long sprintId) {
}
