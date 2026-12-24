package com.taskflow.auth.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "taskflow.jwt")
public record JwtProperties(
        String secret,
        String issuer,
        long accessExpirationMs,
        long refreshExpirationMs,
        String cookieName,
        boolean cookieSecure,
        String cookiePath,
        String cookieSameSite
) {}
