package com.taskflow.task.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record RejectTaskRequest(
        @NotBlank(message = "Rejection reason is required")
        @Size(max = 2000, message = "Rejection reason is too long")
        String reason
) {}
