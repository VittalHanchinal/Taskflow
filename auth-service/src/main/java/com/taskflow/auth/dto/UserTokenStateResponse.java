package com.taskflow.auth.dto;

import com.taskflow.auth.entity.Role;

public record UserTokenStateResponse(
        Long userId,
        Role role,
        boolean active,
        int tokenVersion
) {}
