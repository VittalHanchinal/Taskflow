package com.taskflow.project.dto;

import com.taskflow.project.entity.TeamMemberRole;
import jakarta.validation.constraints.NotNull;

public record UpdateTeamMemberRoleRequest(
        @NotNull(message = "Team role is required") TeamMemberRole teamRole) {
}