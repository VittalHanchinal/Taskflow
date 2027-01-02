package com.taskflow.auth.mapper;

import com.taskflow.auth.dto.UserResponse;
import com.taskflow.auth.dto.UserSummaryResponse;
import com.taskflow.auth.entity.User;

public final class UserMapper {

    private UserMapper() {}

    public static UserResponse toResponse(User user) {
        return toResponse(user, false);
    }

    public static UserResponse toResponse(User user, boolean pendingActivation) {
        return new UserResponse(
                user.getId(),
                user.getFirstName(),
                user.getLastName(),
                user.getFullName(),
                user.getEmail(),
                user.getRole(),
                user.getJobTitle(),
                user.getPhone(),
                user.isActive(),
                pendingActivation,
                user.getLastLoginAt(),
                user.getCreatedAt(),
                user.getUpdatedAt()
        );
    }

    public static UserSummaryResponse toSummary(User user) {
        return new UserSummaryResponse(
                user.getId(),
                user.getFullName(),
                user.getEmail(),
                user.getRole(),
                user.getJobTitle(),
                user.isActive()
        );
    }
}
