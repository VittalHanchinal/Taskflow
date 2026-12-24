package com.taskflow.task.dto;

import java.time.Instant;

public record TaskActivityResponse(
        Long id,
        Long taskId,
        String activityType,
        String fieldName,
        String oldValue,
        String newValue,
        String comment,
        Long performedBy,
        String performedByName,
        Instant createdAt
) {}
