package com.taskflow.project.dto;

import java.util.List;
import java.util.Map;

public record UserAccessDto(
        Long userId,
        String role,
        boolean active,
        int tokenVersion,
        List<String> permissions,
        Map<String, Boolean> features) {
}