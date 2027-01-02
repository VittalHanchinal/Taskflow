
package com.taskflow.auth.dto;

import java.util.List;

public record InternalUserAccessResponse(
        Long userId,
        String role,
        boolean active,
        int tokenVersion,
        List<String> permissions) {
}