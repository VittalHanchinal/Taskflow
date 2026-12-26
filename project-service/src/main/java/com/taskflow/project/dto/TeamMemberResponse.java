package com.taskflow.project.dto;

import java.time.Instant;

public record TeamMemberResponse(
        Long id,
        Long teamId,
        Long userId,
        String fullName,
        String email,
        String systemRole,
        String jobTitle,
        boolean active,
        Instant joinedAt
) {}
