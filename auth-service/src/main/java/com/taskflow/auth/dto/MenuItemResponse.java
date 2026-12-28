package com.taskflow.auth.dto;

public record MenuItemResponse(
        String code,
        String label,
        String path,
        String icon) {
}