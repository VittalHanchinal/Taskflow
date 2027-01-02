package com.taskflow.task.dto;

import java.time.Instant;

public record NotificationResponse(
        Long id,
        Long taskId,
        String type,
        String title,
        String message,
        boolean read,
        Instant createdAt
) {}
