package com.taskflow.auth.dto;

public record PermissionResponse(
        Long id,
        String code,
        String module,
        String type,
        String label,
        String routePath,
        String icon,
        int sortOrder) {
}