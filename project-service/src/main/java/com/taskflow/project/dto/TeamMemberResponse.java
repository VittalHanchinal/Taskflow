package com.taskflow.project.dto;

import com.taskflow.project.entity.TeamMemberRole;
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
                TeamMemberRole teamRole,
                Instant joinedAt) {
}