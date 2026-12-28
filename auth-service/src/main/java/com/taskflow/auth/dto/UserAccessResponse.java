package com.taskflow.auth.dto;

import java.util.List;
import java.util.Map;

public record UserAccessResponse(
        String role,
        String homeRoute,
        List<String> permissions,
        List<MenuItemResponse> menus,
        Map<String, Boolean> features) {
}