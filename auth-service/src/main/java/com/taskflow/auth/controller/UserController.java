package com.taskflow.auth.controller;

import com.taskflow.auth.dto.*;
import com.taskflow.auth.entity.Role;
import com.taskflow.auth.security.AuthPrincipal;
import com.taskflow.auth.service.UserService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/users")
public class UserController {

    private final UserService userService;

    public UserController(UserService userService) {
        this.userService = userService;
    }

    @GetMapping
    @PreAuthorize("@perm.has('USER_MANAGE') or @perm.has('PROJECT_CREATE') or @perm.has('PROJECT_MEMBER_MANAGE') or @perm.has('TEAM_CREATE') or @perm.has('TEAM_EDIT') or @perm.has('ACCESS_MANAGE')")
    public ResponseEntity<ApiResponse<PageResponse<UserResponse>>> listUsers(
            @RequestParam(required = false) Role role,
            @RequestParam(required = false) Boolean active,
            @RequestParam(required = false) String search,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size,
            @RequestParam(defaultValue = "createdAt") String sortBy,
            @RequestParam(defaultValue = "desc") String sortDir) {
        return ResponseEntity.ok(ApiResponse.ok(
                userService.listUsers(role, active, search, page, size, sortBy, sortDir)
        ));
    }

    @GetMapping("/{id}")
    @PreAuthorize("@perm.has('USER_MANAGE') or @perm.has('PROJECT_CREATE') or @perm.has('PROJECT_MEMBER_MANAGE') or @perm.has('TEAM_CREATE') or @perm.has('TEAM_EDIT') or @perm.has('ACCESS_MANAGE')")
    public ResponseEntity<ApiResponse<UserResponse>> getUser(@PathVariable Long id) {
        return ResponseEntity.ok(ApiResponse.ok(userService.getUserById(id)));
    }

    @PostMapping
    @PreAuthorize("@perm.has('USER_MANAGE')")
    public ResponseEntity<ApiResponse<UserResponse>> createUser(@Valid @RequestBody AdminCreateUserRequest request) {
        UserResponse created = userService.createUser(request);
        String msg = created.pendingActivation()
                ? "User invited successfully. Activation email sent."
                : "User created successfully";
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok(msg, created));
    }

    @PostMapping("/{id}/resend-invite")
    @PreAuthorize("@perm.has('USER_MANAGE')")
    public ResponseEntity<ApiResponse<UserResponse>> resendInvite(@PathVariable Long id) {
        return ResponseEntity.ok(ApiResponse.ok(
                "Activation invite resent successfully.",
                userService.resendInvite(id)));
    }

    @PatchMapping("/{id}/status")
    @PreAuthorize("@perm.has('USER_MANAGE')")
    public ResponseEntity<ApiResponse<UserResponse>> updateStatus(
            @PathVariable Long id,
            @Valid @RequestBody UpdateUserStatusRequest request,
            @AuthenticationPrincipal AuthPrincipal principal) {
        UserResponse updated = userService.updateStatus(id, request.active(), principal.userId());
        String msg = request.active() ? "User activated" : "User deactivated";
        return ResponseEntity.ok(ApiResponse.ok(msg, updated));
    }

    @GetMapping("/stats")
    @PreAuthorize("@perm.has('USER_MANAGE')")
    public ResponseEntity<ApiResponse<UserStatsResponse>> getStats() {
        return ResponseEntity.ok(ApiResponse.ok(userService.getStats()));
    }
}
