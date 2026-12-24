package com.taskflow.project.dto;

import java.time.Instant;

public record ProjectAuditResponse(
        Long id,
        Long projectId,
        String action,
        String details,
        Long performedBy,
        String performedByName,
        Instant createdAt
) {}
