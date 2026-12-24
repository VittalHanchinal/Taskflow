package com.taskflow.auth.dto;

import jakarta.validation.constraints.NotEmpty;
import java.util.List;

public record BatchUserLookupRequest(
        @NotEmpty(message = "At least one user ID is required")
        List<Long> userIds
) {}
