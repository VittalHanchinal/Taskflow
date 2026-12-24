package com.taskflow.task.config;

import com.taskflow.task.exception.ApiException;
import feign.RequestInterceptor;
import feign.codec.ErrorDecoder;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.http.HttpStatus;

public class FeignConfig {

    public static final String INTERNAL_KEY_HEADER = "X-Internal-Service-Key";

    @Bean
    public RequestInterceptor internalKeyInterceptor(@Value("${taskflow.internal.service-key}") String internalKey) {
        return template -> template.header(INTERNAL_KEY_HEADER, internalKey);
    }

    @Bean
    public ErrorDecoder feignErrorDecoder() {
        return (methodKey, response) -> switch (response.status()) {
            case 404 -> new ApiException(HttpStatus.NOT_FOUND, "UPSTREAM_RESOURCE_NOT_FOUND", "Referenced resource does not exist");
            case 403 -> new ApiException(HttpStatus.BAD_GATEWAY, "INTERNAL_AUTH_REJECTED", "Inter-service authentication failed");
            case 502, 503, 504 -> new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "UPSTREAM_UNAVAILABLE", "Downstream service is temporarily unavailable");
            default -> new ApiException(HttpStatus.BAD_GATEWAY, "UPSTREAM_ERROR", "Inter-service call failed (HTTP " + response.status() + ")");
        };
    }
}
