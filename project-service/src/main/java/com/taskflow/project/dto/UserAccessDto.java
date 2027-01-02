package com.taskflow.project.dto;

import java.util.List;

public record UserAccessDto(
        Long userId,
        String role,
        boolean active,
        int tokenVersion,
        List<String> permissions) {
}