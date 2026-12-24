package com.taskflow.project.dto;

public record UserSummaryDto(
        Long id,
        String fullName,
        String email,
        String role,
        String jobTitle,
        boolean active
) {}
