package com.taskflow.auth.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record SaveOverrideRequest(
        @NotNull(message = "userId is required") Long userId,

        @NotNull(message = "permissionId is required") Long permissionId,

        @NotBlank(message = "effect is required") @Pattern(regexp = "^(ALLOW|DENY)$", message = "effect must be ALLOW or DENY") String effect,

        @Size(max = 255) String reason) {
}