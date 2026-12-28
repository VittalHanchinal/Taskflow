package com.taskflow.auth.dto;

import jakarta.validation.constraints.NotNull;
import java.util.List;

public record UpdateRolePermissionsRequest(
        @NotNull(message = "permissionIds is required") List<Long> permissionIds) {
}