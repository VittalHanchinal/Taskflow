package com.taskflow.auth.security;

import com.taskflow.auth.service.AccessMetadataService;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;

@Component("perm")
public class PermissionChecker {

    private final AccessMetadataService accessMetadataService;

    public PermissionChecker(AccessMetadataService accessMetadataService) {
        this.accessMetadataService = accessMetadataService;
    }

    public boolean has(String permissionCode) {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !(auth.getPrincipal() instanceof AuthPrincipal principal)) {
            return false;
        }
        return accessMetadataService.getPermissionCodeSet(principal.userId()).contains(permissionCode);
    }
}

