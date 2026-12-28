package com.taskflow.auth.dto;

public record RoleSummaryResponse(
        Long id,
        String code,
        String displayName,
        String homeRoute,
        boolean systemRole,
        boolean active) {
}