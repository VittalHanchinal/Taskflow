package com.taskflow.project.security;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.io.Decoders;
import io.jsonwebtoken.security.Keys;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import javax.crypto.SecretKey;

@Component
public class JwtTokenVerifier {

    private final SecretKey signingKey;
    private final String issuer;

    public JwtTokenVerifier(@Value("${taskflow.jwt.secret}") String secret,
                            @Value("${taskflow.jwt.issuer:taskflow-auth}") String issuer) {
        if (secret == null || secret.isBlank()) {
            throw new IllegalStateException("JWT_SECRET environment variable must be configured.");
        }
        byte[] keyBytes = Decoders.BASE64.decode(secret);
        if (keyBytes.length < 32) {
            throw new IllegalStateException("JWT_SECRET must decode to at least 256 bits.");
        }
        this.signingKey = Keys.hmacShaKeyFor(keyBytes);
        this.issuer = issuer;
    }

    public AuthPrincipal verify(String token) {
        Claims claims = Jwts.parser()
                .verifyWith(signingKey)
                .requireIssuer(issuer)
                .build()
                .parseSignedClaims(token)
                .getPayload();

        if (!"access".equals(claims.get("typ", String.class))) {
            throw new JwtException("Invalid token type");
        }
        Integer tokenVersion = claims.get("tv", Integer.class);
        if (tokenVersion == null) {
            throw new JwtException("Missing token version");
        }
        return new AuthPrincipal(
                Long.parseLong(claims.getSubject()),
                claims.get("email", String.class),
                claims.get("role", String.class),
                claims.get("name", String.class),
                tokenVersion
        );
    }
}
