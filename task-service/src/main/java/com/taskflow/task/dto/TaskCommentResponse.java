package com.taskflow.task.dto;

import java.time.Instant;

public record TaskCommentResponse(
        Long id,
        Long taskId,
        Long authorId,
        String authorName,
        String authorRole,
        String content,
        Instant createdAt,
        Instant updatedAt
) {}
