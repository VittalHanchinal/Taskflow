package com.taskflow.auth.dto;

import com.taskflow.auth.entity.Role;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record AdminCreateUserRequest(
        @NotBlank(message = "First name is required")
        @Size(max = 80)
        String firstName,

        @NotBlank(message = "Last name is required")
        @Size(max = 80)
        String lastName,

        @NotBlank(message = "Email is required")
        @Email(message = "Provide a valid email address")
        @Size(max = 160)
        String email,

        @Size(max = 72)
        String password,

        @NotNull(message = "Role is required")
        Role role,

        @Size(max = 120)
        String jobTitle,

        @Size(max = 30)
        String phone
) {}
