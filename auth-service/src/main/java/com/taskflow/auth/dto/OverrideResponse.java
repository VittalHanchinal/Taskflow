package com.taskflow.auth.dto;

import java.time.Instant;

public record OverrideResponse(
        Long id,
        Long userId,
        String userName,
        String userEmail,
        String userRole,
        Long permissionId,
        String permissionCode,
        String permissionLabel,
        String effect,
        String reason,
        Instant createdAt
) {}
