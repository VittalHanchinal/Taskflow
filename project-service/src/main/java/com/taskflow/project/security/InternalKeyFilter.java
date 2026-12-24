package com.taskflow.project.security;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.taskflow.project.dto.ApiResponse;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;

@Component
public class InternalKeyFilter extends OncePerRequestFilter {

    public static final String INTERNAL_KEY_HEADER = "X-Internal-Service-Key";

    private final byte[] expectedKeyBytes;
    private final ObjectMapper objectMapper;

    public InternalKeyFilter(@Value("${taskflow.internal.service-key}") String expectedKey,
                             ObjectMapper objectMapper) {
        if (expectedKey == null || expectedKey.isBlank()) {
            throw new IllegalStateException("INTERNAL_SERVICE_KEY environment variable must be configured.");
        }
        this.expectedKeyBytes = expectedKey.getBytes(StandardCharsets.UTF_8);
        this.objectMapper = objectMapper;
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        return !request.getRequestURI().startsWith("/internal/");
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request,
                                    HttpServletResponse response,
                                    FilterChain filterChain) throws ServletException, IOException {
        String providedKey = request.getHeader(INTERNAL_KEY_HEADER);
        boolean valid = providedKey != null
                && MessageDigest.isEqual(expectedKeyBytes, providedKey.getBytes(StandardCharsets.UTF_8));
        if (!valid) {
            response.setStatus(HttpServletResponse.SC_FORBIDDEN);
            response.setContentType(MediaType.APPLICATION_JSON_VALUE);
            objectMapper.writeValue(
                    response.getWriter(),
                    ApiResponse.error("INVALID_INTERNAL_KEY", "Access to internal endpoint denied", request.getRequestURI())
            );
            return;
        }
        filterChain.doFilter(request, response);
    }
}
