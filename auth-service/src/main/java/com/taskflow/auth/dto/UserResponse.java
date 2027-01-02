package com.taskflow.auth.dto;

import com.taskflow.auth.entity.Role;
import java.time.Instant;

public record UserResponse(
        Long id,
        String firstName,
        String lastName,
        String fullName,
        String email,
        Role role,
        String jobTitle,
        String phone,
        boolean active,
        boolean pendingActivation,
        Instant lastLoginAt,
        Instant createdAt,
        Instant updatedAt
) {}
