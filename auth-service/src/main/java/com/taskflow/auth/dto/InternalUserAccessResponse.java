
package com.taskflow.auth.dto;

import java.util.List;
import java.util.Map;

public record InternalUserAccessResponse(
        Long userId,
        String role,
        boolean active,
        int tokenVersion,
        List<String> permissions,
        Map<String, Boolean> features) {
}