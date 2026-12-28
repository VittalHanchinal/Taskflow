package com.taskflow.project.security;

import java.util.Set;

public record AuthPrincipal(
        Long userId,
        String email,
        String role,
        String fullName,
        int tokenVersion,
        Set<String> permissions) {
    public AuthPrincipal(Long userId, String email, String role, String fullName, int tokenVersion) {
        this(userId, email, role, fullName, tokenVersion, Set.of());
    }

    public boolean hasPermission(String code) {
        return permissions != null && permissions.contains(code);
    }

    public boolean isAdmin() {
        return "ADMIN".equals(role);
    }

    public boolean isProjectManager() {
        return "PROJECT_MANAGER".equals(role);
    }

    public boolean isEmployee() {
        return "EMPLOYEE".equals(role);
    }
}