package com.taskflow.auth.service;

import com.taskflow.auth.dto.*;
import com.taskflow.auth.entity.*;
import com.taskflow.auth.exception.ApiException;
import com.taskflow.auth.repository.*;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;
import java.util.concurrent.ConcurrentHashMap;

@Service
public class AccessMetadataService {

    private static final long CACHE_TTL_MS = 60_000L;

    private final RoleRepository roleRepository;
    private final PermissionRepository permissionRepository;
    private final RolePermissionRepository rolePermissionRepository;
    private final UserPermissionOverrideRepository overrideRepository;
    private final FeatureFlagRepository featureFlagRepository;
    private final UserRepository userRepository;

    private final Map<Long, CachedAccess> userCache = new ConcurrentHashMap<>();

    private record CachedAccess(UserAccessResponse access, long expiresAtMs) {
        boolean isExpired() {
            return System.currentTimeMillis() > expiresAtMs;
        }
    }

    public AccessMetadataService(
            RoleRepository roleRepository,
            PermissionRepository permissionRepository,
            RolePermissionRepository rolePermissionRepository,
            UserPermissionOverrideRepository overrideRepository,
            FeatureFlagRepository featureFlagRepository,
            UserRepository userRepository
    ) {
        this.roleRepository = roleRepository;
        this.permissionRepository = permissionRepository;
        this.rolePermissionRepository = rolePermissionRepository;
        this.overrideRepository = overrideRepository;
        this.featureFlagRepository = featureFlagRepository;
        this.userRepository = userRepository;
    }

    @Transactional(readOnly = true)
    public UserAccessResponse getUserAccess(Long userId) {
        CachedAccess cached = userCache.get(userId);
        if (cached != null && !cached.isExpired()) {
            return cached.access();
        }

        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "USER_NOT_FOUND", "User not found"));

        RoleEntity role = resolveRole(user);
        Map<String, Boolean> features = loadFeatureMap();

        Map<String, Permission> effective = new LinkedHashMap<>();
        for (Permission p : rolePermissionRepository.findActivePermissionsByRoleId(role.getId())) {
            effective.put(p.getCode(), p);
        }

        for (UserPermissionOverride ov : overrideRepository.findActiveByUserId(userId)) {
            Permission p = ov.getPermission();
            if ("ALLOW".equalsIgnoreCase(ov.getEffect())) {
                effective.put(p.getCode(), p);
            } else if ("DENY".equalsIgnoreCase(ov.getEffect())) {
                effective.remove(p.getCode());
            }
        }

        if (!Boolean.TRUE.equals(features.getOrDefault("TEAM_GROUPING", true))) {
            effective.keySet().removeIf(code -> code.startsWith("TEAM_") || code.equals("MENU_TEAMS"));
        }
        if (!Boolean.TRUE.equals(features.getOrDefault("ACCESS_CONTROL_UI", true))) {
            effective.remove("MENU_ACCESS_CONTROL");
        }

        // Prevent dead sidebar links: hide a menu if the user lacks its required page permission
        if (!effective.containsKey("USER_MANAGE")) {
            effective.remove("MENU_USERS");
        }
        if (!effective.containsKey("ACCESS_MANAGE")) {
            effective.remove("MENU_ACCESS_CONTROL");
        }

        List<String> permissionCodes = effective.values().stream()
                .filter(p -> !"MENU".equalsIgnoreCase(p.getType()))
                .map(Permission::getCode)
                .toList();

        List<MenuItemResponse> menus = effective.values().stream()
                .filter(p -> "MENU".equalsIgnoreCase(p.getType()))
                .sorted(Comparator.comparingInt(Permission::getSortOrder))
                .map(p -> new MenuItemResponse(
                        p.getCode(),
                        p.getLabel(),
                        "MENU_DASHBOARD".equals(p.getCode()) ? role.getHomeRoute() : p.getRoutePath(),
                        p.getIcon()
                ))
                .toList();

        UserAccessResponse response = new UserAccessResponse(
                role.getCode(),
                role.getHomeRoute(),
                permissionCodes,
                menus,
                features
        );

        userCache.put(userId, new CachedAccess(response, System.currentTimeMillis() + CACHE_TTL_MS));
        return response;
    }

    @Transactional(readOnly = true)
    public InternalUserAccessResponse getInternalUserAccess(Long userId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "USER_NOT_FOUND", "User not found"));
        UserAccessResponse access = getUserAccess(userId);
        return new InternalUserAccessResponse(
                user.getId(),
                access.role(),
                user.isActive(),
                user.getTokenVersion(),
                access.permissions(),
                access.features()
        );
    }

    @Transactional(readOnly = true)
    public Set<String> getPermissionCodeSet(Long userId) {
        return new HashSet<>(getUserAccess(userId).permissions());
    }

    @Transactional(readOnly = true)
    public List<RoleSummaryResponse> listRoles() {
        return roleRepository.findAllByOrderByIdAsc().stream()
                .map(r -> new RoleSummaryResponse(
                        r.getId(), r.getCode(), r.getDisplayName(),
                        r.getHomeRoute(), r.isSystemRole(), r.isActive()
                ))
                .toList();
    }

    @Transactional
    public RoleSummaryResponse createRole(CreateRoleRequest req) {
        if (roleRepository.existsByCode(req.code())) {
            throw new ApiException(HttpStatus.CONFLICT, "ROLE_EXISTS", "Role code already exists: " + req.code());
        }
        RoleEntity role = new RoleEntity();
        role.setCode(req.code());
        role.setDisplayName(req.displayName().trim());
        role.setHomeRoute(req.homeRoute() == null || req.homeRoute().isBlank()
                ? "/employee/dashboard"
                : req.homeRoute().trim());
        role.setSystemRole(false);
        role.setActive(true);
        RoleEntity saved = roleRepository.save(role);
        return new RoleSummaryResponse(
                saved.getId(), saved.getCode(), saved.getDisplayName(),
                saved.getHomeRoute(), saved.isSystemRole(), saved.isActive()
        );
    }

    @Transactional(readOnly = true)
    public List<PermissionResponse> listPermissions() {
        return permissionRepository.findByActiveTrueOrderBySortOrderAsc().stream()
                .map(p -> new PermissionResponse(
                        p.getId(), p.getCode(), p.getModule(), p.getType(),
                        p.getLabel(), p.getRoutePath(), p.getIcon(), p.getSortOrder()
                ))
                .toList();
    }

    @Transactional(readOnly = true)
    public List<Long> getRolePermissionIds(Long roleId) {
        if (!roleRepository.existsById(roleId)) {
            throw new ApiException(HttpStatus.NOT_FOUND, "ROLE_NOT_FOUND", "Role not found");
        }
        return rolePermissionRepository.findPermissionIdsByRoleId(roleId);
    }

    @Transactional
    public List<Long> updateRolePermissions(Long roleId, UpdateRolePermissionsRequest req) {
        RoleEntity role = roleRepository.findById(roleId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "ROLE_NOT_FOUND", "Role not found"));

        Set<Long> uniqueIds = new LinkedHashSet<>(req.permissionIds());
        List<Permission> perms = uniqueIds.isEmpty()
                ? List.of()
                : permissionRepository.findByIdIn(uniqueIds);

        if (role.isSystemRole() && "ADMIN".equals(role.getCode())) {
            boolean keepsAccessManage = perms.stream().anyMatch(p -> "ACCESS_MANAGE".equals(p.getCode()));
            if (!keepsAccessManage) {
                throw new ApiException(
                        HttpStatus.BAD_REQUEST,
                        "LOCKOUT_PREVENTED",
                        "Cannot remove ACCESS_MANAGE from ADMIN role"
                );
            }
        }

        rolePermissionRepository.deleteByRoleId(roleId);
        rolePermissionRepository.flush();

        if (!perms.isEmpty()) {
            List<RolePermission> links = perms.stream()
                    .map(p -> new RolePermission(role, p))
                    .toList();
            rolePermissionRepository.saveAll(links);
        }

        clearCache();
        return perms.stream().map(Permission::getId).toList();
    }

    @Transactional(readOnly = true)
    public List<FeatureFlagResponse> listFeatureFlags() {
        return featureFlagRepository.findAllByOrderByCodeAsc().stream()
                .map(f -> new FeatureFlagResponse(f.getCode(), f.isEnabled(), f.getDescription(), f.getUpdatedAt()))
                .toList();
    }

    @Transactional
    public FeatureFlagResponse toggleFeatureFlag(String code, ToggleFeatureFlagRequest req) {
        FeatureFlag flag = featureFlagRepository.findById(code)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "FLAG_NOT_FOUND", "Feature flag not found: " + code));
        flag.setEnabled(req.enabled());
        FeatureFlag saved = featureFlagRepository.save(flag);
        clearCache();
        return new FeatureFlagResponse(saved.getCode(), saved.isEnabled(), saved.getDescription(), saved.getUpdatedAt());
    }

    @Transactional(readOnly = true)
    public List<OverrideResponse> listOverrides(Long userId) {
        List<UserPermissionOverride> list = userId != null
                ? overrideRepository.findAllWithDetailsByUserId(userId)
                : overrideRepository.findAllWithDetails();
        return list.stream()
                .map(o -> new OverrideResponse(
                        o.getId(),
                        o.getUser().getId(),
                        o.getUser().getFullName(),
                        o.getUser().getEmail(),
                        o.getUser().getRole().name(),
                        o.getPermission().getId(),
                        o.getPermission().getCode(),
                        o.getPermission().getLabel(),
                        o.getEffect(),
                        o.getReason(),
                        o.getCreatedAt()
                ))
                .toList();
    }

    @Transactional
    public void saveOverride(SaveOverrideRequest req) {
        User user = userRepository.findById(req.userId())
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "USER_NOT_FOUND", "User not found"));
        Permission perm = permissionRepository.findById(req.permissionId())
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "PERMISSION_NOT_FOUND", "Permission not found"));

        UserPermissionOverride override = overrideRepository
                .findByUserIdAndPermissionId(req.userId(), req.permissionId())
                .orElseGet(UserPermissionOverride::new);

        override.setUser(user);
        override.setPermission(perm);
        override.setEffect(req.effect());
        override.setReason(req.reason());
        overrideRepository.save(override);

        clearCacheForUser(req.userId());
    }

    @Transactional
    public void deleteOverride(Long userId, Long permissionId) {
        overrideRepository.deleteByUserIdAndPermissionId(userId, permissionId);
        clearCacheForUser(userId);
    }

    public void clearCache() {
        userCache.clear();
    }

    public void clearCacheForUser(Long userId) {
        userCache.remove(userId);
    }

    private RoleEntity resolveRole(User user) {
        if (user.getRoleId() != null) {
            return roleRepository.findById(user.getRoleId())
                    .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "ROLE_NOT_FOUND", "Assigned role not found"));
        }
        return roleRepository.findByCode(user.getRole().name())
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "ROLE_NOT_FOUND", "Role not found: " + user.getRole()));
    }

    private Map<String, Boolean> loadFeatureMap() {
        Map<String, Boolean> map = new LinkedHashMap<>();
        for (FeatureFlag flag : featureFlagRepository.findAllByOrderByCodeAsc()) {
            map.put(flag.getCode(), flag.isEnabled());
        }
        return map;
    }
}
