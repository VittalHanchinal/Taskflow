package com.taskflow.auth.dto;

import com.taskflow.auth.entity.Role;

public record UserSummaryResponse(
        Long id,
        String fullName,
        String email,
        Role role,
        String jobTitle,
        boolean active
) {}
