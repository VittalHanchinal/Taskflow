package com.taskflow.project.dto;

public record UserTokenStateDto(
        Long userId,
        String role,
        boolean active,
        int tokenVersion
) {}
