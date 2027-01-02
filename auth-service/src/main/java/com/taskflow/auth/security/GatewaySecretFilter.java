package com.taskflow.auth.security; // change 'auth' -> 'project' / 'task'

import com.fasterxml.jackson.databind.ObjectMapper;
import com.taskflow.auth.dto.ApiResponse; // change 'auth' -> 'project' / 'task'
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
public class GatewaySecretFilter extends OncePerRequestFilter {

    public static final String GATEWAY_SECRET_HEADER = "X-Gateway-Secret";

    private final byte[] expectedSecretBytes;
    private final ObjectMapper objectMapper;

    public GatewaySecretFilter(@Value("${taskflow.gateway.secret}") String expectedSecret,
            ObjectMapper objectMapper) {
        if (expectedSecret == null || expectedSecret.isBlank()) {
            throw new IllegalStateException("GATEWAY_SECRET environment variable must be configured.");
        }
        this.expectedSecretBytes = expectedSecret.getBytes(StandardCharsets.UTF_8);
        this.objectMapper = objectMapper;
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        // Only protect /api/** (leaves /actuator/health and /internal/** to
        // InternalKeyFilter)
        return !request.getRequestURI().startsWith("/api/");
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain) throws ServletException, IOException {
        String provided = request.getHeader(GATEWAY_SECRET_HEADER);
        boolean valid = provided != null
                && MessageDigest.isEqual(expectedSecretBytes, provided.getBytes(StandardCharsets.UTF_8));

        if (!valid) {
            response.setStatus(HttpServletResponse.SC_FORBIDDEN);
            response.setContentType(MediaType.APPLICATION_JSON_VALUE);
            objectMapper.writeValue(
                    response.getWriter(),
                    ApiResponse.error("DIRECT_ACCESS_BLOCKED",
                            "Requests must go through the API Gateway",
                            request.getRequestURI()));
            return;
        }
        filterChain.doFilter(request, response);
    }
}