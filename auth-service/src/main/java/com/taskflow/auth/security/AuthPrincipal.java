package com.taskflow.auth.security;

import com.taskflow.auth.entity.Role;
import java.time.Instant;

public record AuthPrincipal(
        Long userId,
        String email,
        Role role,
        String fullName,
        String jti,
        int tokenVersion,
        Instant expiresAt
) {}
