package com.taskflow.project.dto;

import com.taskflow.project.entity.TeamMemberRole;
import jakarta.validation.constraints.NotNull;

public record AddTeamMemberRequest(
                @NotNull(message = "User ID is required") Long userId,
                TeamMemberRole teamRole) {
}