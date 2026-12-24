package com.taskflow.task.dto;

public record UserTokenStateDto(Long userId, String role, boolean active, int tokenVersion) {}
