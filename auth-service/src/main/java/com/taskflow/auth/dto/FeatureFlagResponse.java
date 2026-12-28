package com.taskflow.auth.dto;

import java.time.Instant;

public record FeatureFlagResponse(
        String code,
        boolean enabled,
        String description,
        Instant updatedAt) {
}
