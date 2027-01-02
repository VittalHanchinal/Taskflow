package com.taskflow.gateway.filter;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.taskflow.gateway.security.JwtTokenValidator;
import io.jsonwebtoken.ExpiredJwtException;
import io.jsonwebtoken.JwtException;
import org.springframework.cloud.gateway.filter.GatewayFilterChain;
import org.springframework.cloud.gateway.filter.GlobalFilter;
import org.springframework.core.Ordered;
import org.springframework.core.io.buffer.DataBuffer;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.server.reactive.ServerHttpRequest;
import org.springframework.http.server.reactive.ServerHttpResponse;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ServerWebExchange;
import reactor.core.publisher.Mono;
import org.springframework.beans.factory.annotation.Value;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

@Component
public class JwtAndHeaderSanitizationFilter implements GlobalFilter, Ordered {

    private static final Set<String> PUBLIC_PATHS = Set.of(
            "/api/v1/auth/login",
            "/api/v1/auth/refresh",
            "/api/v1/auth/activate",
            "/api/v1/auth/forgot-password",
            "/api/v1/auth/reset-password",
            "/actuator/health",
            "/actuator/info");

    private final String gatewaySecret;

    public JwtAndHeaderSanitizationFilter(
            JwtTokenValidator tokenValidator,
            ObjectMapper objectMapper,
            @Value("${taskflow.gateway.secret}") String gatewaySecret) {
        if (gatewaySecret == null || gatewaySecret.isBlank()) {
            throw new IllegalStateException("GATEWAY_SECRET environment variable must be configured.");
        }
        this.tokenValidator = tokenValidator;
        this.objectMapper = objectMapper;
        this.gatewaySecret = gatewaySecret;
    }

    private static final List<String> STRIPPED_HEADERS = List.of(
            "X-User-Id",
            "X-User-Email",
            "X-User-Role",
            "X-Auth-Verified",
            "X-Internal-Service-Key",
            "X-Gateway-Secret");

    private final JwtTokenValidator tokenValidator;
    private final ObjectMapper objectMapper;

    @Override
    public int getOrder() {
        return Ordered.HIGHEST_PRECEDENCE + 10;
    }

    @Override
    public Mono<Void> filter(ServerWebExchange exchange, GatewayFilterChain chain) {
        ServerHttpRequest request = exchange.getRequest();
        String path = request.getURI().getPath();

        // Block internal endpoints from ever being reached via the public gateway
        if (path.startsWith("/internal/") || path.equals("/internal")) {
            return writeError(exchange, HttpStatus.FORBIDDEN, "INTERNAL_ENDPOINT_BLOCKED",
                    "Internal service endpoints are not publicly accessible");
        }

        // Always strip untrusted client-supplied identity/internal headers first
        ServerHttpRequest.Builder sanitizedBuilder = request.mutate();
        for (String header : STRIPPED_HEADERS) {
            sanitizedBuilder.headers(h -> h.remove(header));
        }
        sanitizedBuilder.header("X-Gateway-Secret", gatewaySecret);

        // Allow CORS preflight and public endpoints
        if (request.getMethod() == HttpMethod.OPTIONS || PUBLIC_PATHS.contains(path)) {
            return chain.filter(exchange.mutate().request(sanitizedBuilder.build()).build());
        }

        String authHeader = request.getHeaders().getFirst(HttpHeaders.AUTHORIZATION);
        if (authHeader == null || !authHeader.startsWith("Bearer ")) {
            return writeError(exchange, HttpStatus.UNAUTHORIZED, "UNAUTHORIZED",
                    "Missing or invalid Authorization header");
        }

        String token = authHeader.substring(7).trim();
        try {
            JwtTokenValidator.VerifiedIdentity identity = tokenValidator.validateAccessToken(token);
            sanitizedBuilder
                    .header("X-User-Id", identity.userId())
                    .header("X-User-Role", identity.role())
                    .header("X-User-Email", identity.email())
                    .header("X-Auth-Verified", "true");
            return chain.filter(exchange.mutate().request(sanitizedBuilder.build()).build());
        } catch (ExpiredJwtException ex) {
            return writeError(exchange, HttpStatus.UNAUTHORIZED, "TOKEN_EXPIRED", "Access token has expired");
        } catch (JwtException | IllegalArgumentException ex) {
            return writeError(exchange, HttpStatus.UNAUTHORIZED, "INVALID_TOKEN", "Invalid authentication token");
        }
    }

    private Mono<Void> writeError(ServerWebExchange exchange, HttpStatus status, String errorCode, String message) {
        ServerHttpResponse response = exchange.getResponse();
        response.setStatusCode(status);
        response.getHeaders().setContentType(MediaType.APPLICATION_JSON);

        Map<String, Object> body = new LinkedHashMap<>();
        body.put("success", false);
        body.put("errorCode", errorCode);
        body.put("message", message);
        body.put("path", exchange.getRequest().getURI().getPath());
        body.put("timestamp", Instant.now().toString());

        byte[] bytes;
        try {
            bytes = objectMapper.writeValueAsBytes(body);
        } catch (JsonProcessingException e) {
            bytes = ("{\"success\":false,\"errorCode\":\"" + errorCode + "\"}").getBytes(StandardCharsets.UTF_8);
        }
        DataBuffer buffer = response.bufferFactory().wrap(bytes);
        return response.writeWith(Mono.just(buffer));
    }
}
