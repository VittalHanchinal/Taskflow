package com.taskflow.project.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.time.Instant;
import java.util.Map;

@JsonInclude(JsonInclude.Include.NON_NULL)
public record ApiResponse<T>(
        boolean success,
        String message,
        T data,
        String errorCode,
        Map<String, String> fieldErrors,
        String path,
        Instant timestamp
) {
    public static <T> ApiResponse<T> ok(String message, T data) {
        return new ApiResponse<>(true, message, data, null, null, null, Instant.now());
    }

    public static <T> ApiResponse<T> ok(T data) {
        return ok("Success", data);
    }

    public static ApiResponse<Void> error(String errorCode, String message, String path) {
        return new ApiResponse<>(false, message, null, errorCode, null, path, Instant.now());
    }

    public static ApiResponse<Void> validationError(String message, Map<String, String> fieldErrors, String path) {
        return new ApiResponse<>(false, message, null, "VALIDATION_ERROR", fieldErrors, path, Instant.now());
    }
}
