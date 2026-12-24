package com.taskflow.project.dto;

import com.taskflow.project.entity.ProjectMemberRole;
import java.time.Instant;

public record ProjectMemberResponse(
        Long id,
        Long projectId,
        Long userId,
        String fullName,
        String email,
        String systemRole,
        String jobTitle,
        boolean active,
        ProjectMemberRole projectRole,
        Instant joinedAt
) {}
