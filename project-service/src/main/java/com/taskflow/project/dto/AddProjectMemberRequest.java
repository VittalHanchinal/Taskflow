package com.taskflow.project.dto;

import com.taskflow.project.entity.ProjectMemberRole;
import jakarta.validation.constraints.NotNull;

public record AddProjectMemberRequest(
        @NotNull(message = "User ID is required")
        Long userId,
        ProjectMemberRole projectRole
) {}
