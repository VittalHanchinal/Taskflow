package com.taskflow.auth.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record CreateRoleRequest(
        @NotBlank(message = "Role code is required") @Size(max = 40, message = "Role code must be at most 40 characters") @Pattern(regexp = "^[A-Z][A-Z0-9_]*$", message = "Use UPPER_SNAKE_CASE (e.g. QA_LEAD)") String code,

        @NotBlank(message = "Display name is required") @Size(max = 80, message = "Display name must be at most 80 characters") String displayName,

        @Size(max = 120) String homeRoute) {
}