package com.taskflow.auth.dto;

import java.util.List;

public record UserAccessResponse(
        String role,
        String homeRoute,
        List<String> permissions,
        List<MenuItemResponse> menus) {
}