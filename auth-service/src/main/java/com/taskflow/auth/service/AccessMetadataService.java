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
    private static final Set<String> ADMIN_ONLY_PERMISSIONS = Set.of(
            "USER_MANAGE",
            "ACCESS_MANAGE",
            "PROJECT_CREATE",
            "PROJECT_DELETE",
            "PROJECT_ASSIGN_PM",
            "TEAM_CREATE",
            "TEAM_DELETE");

    private final RoleRepository roleRepository;
    private final PermissionRepository permissionRepository;
    private final RolePermissionRepository rolePermissionRepository;
    private final UserPermissionOverrideRepository overrideRepository;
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
            UserRepository userRepository) {
        this.roleRepository = roleRepository;
        this.permissionRepository = permissionRepository;
        this.rolePermissionRepository = rolePermissionRepository;
        this.overrideRepository = overrideRepository;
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

        Map<String, Permission> effective = new LinkedHashMap<>();
        for (Permission p : rolePermissionRepository.findActivePermissionsByRoleId(role.getId())) {
            effective.put(p.getCode(), p);
        }

        if (user.getRole() != Role.ADMIN) {
            effective.keySet().removeAll(ADMIN_ONLY_PERMISSIONS);
        }

        for (UserPermissionOverride ov : overrideRepository.findActiveByUserId(userId)) {
            Permission p = ov.getPermission();
            if ("ALLOW".equalsIgnoreCase(ov.getEffect())) {
                effective.put(p.getCode(), p);
            } else if ("DENY".equalsIgnoreCase(ov.getEffect())) {
                effective.remove(p.getCode());
            }
        }

        // Prevent dead sidebar links: hide a menu if the user lacks its required page
        // permission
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
                        p.getIcon()))
                .toList();

        UserAccessResponse response = new UserAccessResponse(
                role.getCode(),
                role.getHomeRoute(),
                permissionCodes,
                menus);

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
                access.permissions());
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
                        r.getHomeRoute(), r.isSystemRole(), r.isActive()))
                .toList();
    }

    @Transactional(readOnly = true)
    public List<PermissionResponse> listPermissions() {
        return permissionRepository.findByActiveTrueOrderBySortOrderAsc().stream()
                .map(p -> new PermissionResponse(
                        p.getId(), p.getCode(), p.getModule(), p.getType(),
                        p.getLabel(), p.getRoutePath(), p.getIcon(), p.getSortOrder()))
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
                        "Cannot remove ACCESS_MANAGE from ADMIN role");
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
                        o.getCreatedAt()))
                .toList();
    }

    @Transactional
    public void saveOverride(SaveOverrideRequest req) {
        User user = userRepository.findById(req.userId())
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "USER_NOT_FOUND", "User not found"));
        Permission perm = permissionRepository.findById(req.permissionId())
                .orElseThrow(
                        () -> new ApiException(HttpStatus.NOT_FOUND, "PERMISSION_NOT_FOUND", "Permission not found"));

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
        if (user.getRole() != Role.ADMIN) {
            String mappedCode = resolveEmployeeRoleCode(user.getJobTitle());
            if (mappedCode != null) {
                Optional<RoleEntity> exactRole = roleRepository.findByCode(mappedCode);
                if (exactRole.isPresent()) {
                    return exactRole.get();
                }
                if (Set.of("MANAGER", "PRODUCT_OWNER", "SCRUM_MASTER", "TEAM_LEAD").contains(mappedCode)) {
                    Optional<RoleEntity> fallbackLeader = roleRepository.findByCode("PROJECT_MANAGER");
                    if (fallbackLeader.isPresent()) {
                        return fallbackLeader.get();
                    }
                }
            }
        }
        if (user.getRoleId() != null) {
            return roleRepository.findById(user.getRoleId())
                    .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "ROLE_NOT_FOUND", "Assigned role not found"));
        }
        return roleRepository.findByCode(user.getRole().name())
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "ROLE_NOT_FOUND", "Role not found: " + user.getRole()));
    }

    private String resolveEmployeeRoleCode(String jobTitle) {
        if (jobTitle == null || jobTitle.isBlank()) {
            return null;
        }
        String t = jobTitle.trim().toLowerCase();
        if (t.contains("product owner") || t.contains("business analyst")) {
            return "PRODUCT_OWNER";
        }
        if (t.contains("scrum master")) {
            return "SCRUM_MASTER";
        }
        if (t.contains("manager")) {
            return "MANAGER";
        }
        if (t.contains("lead")) {
            return "TEAM_LEAD";
        }
        if (t.contains("designer") || t.contains("ui/ux") || t.contains("ux")) {
            return "DESIGNER";
        }
        if (t.contains("qa") || t.contains("tester") || t.contains("quality") || t.contains("test")) {
            return "TESTER";
        }
        return "DEVELOPER";
    }
}
