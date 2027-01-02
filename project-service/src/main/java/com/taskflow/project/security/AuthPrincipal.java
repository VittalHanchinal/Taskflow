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

    private static final Set<String> LEADERSHIP_ROLES = Set.of(
            "PROJECT_MANAGER", "MANAGER", "PRODUCT_OWNER", "SCRUM_MASTER", "TEAM_LEAD");
    private static final Set<String> DELIVERY_ROLES = Set.of(
            "EMPLOYEE", "DEVELOPER", "DESIGNER", "TESTER");

    public boolean isProjectManager() {
        return LEADERSHIP_ROLES.contains(role);
    }

    public boolean isEmployee() {
        return DELIVERY_ROLES.contains(role);
    }

    public boolean isTester() {
        return "TESTER".equals(role);
    }
}