package com.taskflow.project.config;

import com.taskflow.project.exception.ApiException;
import com.taskflow.project.security.InternalKeyFilter;
import feign.RequestInterceptor;
import feign.codec.ErrorDecoder;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.http.HttpStatus;

public class FeignConfig {

    @Bean
    public RequestInterceptor internalKeyInterceptor(@Value("${taskflow.internal.service-key}") String internalKey) {
        return template -> template.header(InternalKeyFilter.INTERNAL_KEY_HEADER, internalKey);
    }

    @Bean
    public ErrorDecoder feignErrorDecoder() {
        return (methodKey, response) -> switch (response.status()) {
            case 404 -> new ApiException(HttpStatus.NOT_FOUND, "REFERENCED_USER_NOT_FOUND", "Referenced user does not exist in Auth Service");
            case 403 -> new ApiException(HttpStatus.BAD_GATEWAY, "INTERNAL_AUTH_REJECTED", "Inter-service authentication failed with Auth Service");
            case 503, 502, 504 -> new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "AUTH_SERVICE_UNAVAILABLE", "Auth Service is temporarily unavailable");
            default -> new ApiException(HttpStatus.BAD_GATEWAY, "AUTH_SERVICE_ERROR", "Error communicating with Auth Service (HTTP " + response.status() + ")");
        };
    }
}
