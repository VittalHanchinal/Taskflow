package com.taskflow.project.dto;

import jakarta.validation.constraints.NotNull;

public record AssignManagerRequest(
        @NotNull(message = "Manager user ID is required")
        Long managerId
) {}
