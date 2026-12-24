package com.taskflow.auth.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record UpdateProfileRequest(
        @NotBlank(message = "First name is required")
        @Size(max = 80, message = "First name must not exceed 80 characters")
        String firstName,

        @NotBlank(message = "Last name is required")
        @Size(max = 80, message = "Last name must not exceed 80 characters")
        String lastName,

        @Size(max = 120, message = "Job title must not exceed 120 characters")
        String jobTitle,

        @Size(max = 30, message = "Phone number must not exceed 30 characters")
        String phone
) {}
