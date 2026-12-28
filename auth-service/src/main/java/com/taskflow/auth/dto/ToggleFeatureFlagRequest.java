package com.taskflow.auth.dto;

import jakarta.validation.constraints.NotNull;

public record ToggleFeatureFlagRequest(
        @NotNull(message = "enabled is required") Boolean enabled) {
}