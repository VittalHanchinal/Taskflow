package com.taskflow.auth.controller;

import com.taskflow.auth.dto.*;
import com.taskflow.auth.service.AccessMetadataService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1/access")
public class AccessController {

    private final AccessMetadataService accessMetadataService;

    public AccessController(AccessMetadataService accessMetadataService) {
        this.accessMetadataService = accessMetadataService;
    }

    @GetMapping("/roles")
    @PreAuthorize("@perm.has('ACCESS_MANAGE')")
    public ResponseEntity<ApiResponse<List<RoleSummaryResponse>>> listRoles() {
        return ResponseEntity.ok(ApiResponse.ok(accessMetadataService.listRoles()));
    }

    @PostMapping("/roles")
    @PreAuthorize("@perm.has('ACCESS_MANAGE')")
    public ResponseEntity<ApiResponse<RoleSummaryResponse>> createRole(
            @Valid @RequestBody CreateRoleRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok("Role created", accessMetadataService.createRole(request)));
    }

    @GetMapping("/permissions")
    @PreAuthorize("@perm.has('ACCESS_MANAGE')")
    public ResponseEntity<ApiResponse<List<PermissionResponse>>> listPermissions() {
        return ResponseEntity.ok(ApiResponse.ok(accessMetadataService.listPermissions()));
    }

    @GetMapping("/roles/{roleId}/permissions")
    @PreAuthorize("@perm.has('ACCESS_MANAGE')")
    public ResponseEntity<ApiResponse<List<Long>>> getRolePermissions(@PathVariable Long roleId) {
        return ResponseEntity.ok(ApiResponse.ok(accessMetadataService.getRolePermissionIds(roleId)));
    }

    @PutMapping("/roles/{roleId}/permissions")
    @PreAuthorize("@perm.has('ACCESS_MANAGE')")
    public ResponseEntity<ApiResponse<List<Long>>> updateRolePermissions(
            @PathVariable Long roleId,
            @Valid @RequestBody UpdateRolePermissionsRequest request) {
        return ResponseEntity.ok(ApiResponse.ok(
                "Permissions updated",
                accessMetadataService.updateRolePermissions(roleId, request)));
    }

    @GetMapping("/features")
    public ResponseEntity<ApiResponse<List<FeatureFlagResponse>>> listFeatures() {
        return ResponseEntity.ok(ApiResponse.ok(accessMetadataService.listFeatureFlags()));
    }

    @PatchMapping("/features/{code}")
    @PreAuthorize("@perm.has('ACCESS_MANAGE')")
    public ResponseEntity<ApiResponse<FeatureFlagResponse>> toggleFeature(
            @PathVariable String code,
            @Valid @RequestBody ToggleFeatureFlagRequest request) {
        return ResponseEntity.ok(ApiResponse.ok(
                "Feature flag updated",
                accessMetadataService.toggleFeatureFlag(code, request)));
    }

    @GetMapping("/users/{userId}")
    @PreAuthorize("@perm.has('ACCESS_MANAGE')")
    public ResponseEntity<ApiResponse<UserAccessResponse>> getUserAccessByAdmin(@PathVariable Long userId) {
        return ResponseEntity.ok(ApiResponse.ok(accessMetadataService.getUserAccess(userId)));
    }

    @GetMapping("/overrides")
    @PreAuthorize("@perm.has('ACCESS_MANAGE')")
    public ResponseEntity<ApiResponse<List<OverrideResponse>>> listOverrides(
            @RequestParam(required = false) Long userId) {
        return ResponseEntity.ok(ApiResponse.ok(accessMetadataService.listOverrides(userId)));
    }

    @PutMapping("/overrides")
    @PreAuthorize("@perm.has('ACCESS_MANAGE')")
    public ResponseEntity<ApiResponse<Void>> saveOverride(@Valid @RequestBody SaveOverrideRequest request) {
        accessMetadataService.saveOverride(request);
        return ResponseEntity.ok(ApiResponse.ok("Override saved", null));
    }

    @DeleteMapping("/overrides/{userId}/{permissionId}")
    @PreAuthorize("@perm.has('ACCESS_MANAGE')")
    public ResponseEntity<ApiResponse<Void>> deleteOverride(
            @PathVariable Long userId,
            @PathVariable Long permissionId) {
        accessMetadataService.deleteOverride(userId, permissionId);
        return ResponseEntity.ok(ApiResponse.ok("Override removed", null));
    }
}