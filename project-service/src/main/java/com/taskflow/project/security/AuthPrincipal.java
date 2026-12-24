package com.taskflow.project.security;

public record AuthPrincipal(
        Long userId,
        String email,
        String role,
        String fullName,
        int tokenVersion
) {
    public boolean isAdmin() { return "ADMIN".equals(role); }
    public boolean isProjectManager() { return "PROJECT_MANAGER".equals(role); }
    public boolean isEmployee() { return "EMPLOYEE".equals(role); }
}
