package com.taskflow.auth.service;

import com.taskflow.auth.entity.ActionTokenPurpose;
import com.taskflow.auth.entity.User;
import com.taskflow.auth.entity.UserActionToken;
import com.taskflow.auth.exception.ApiException;
import com.taskflow.auth.repository.UserActionTokenRepository;
import com.taskflow.auth.security.JwtService;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;

@Service
public class AccountTokenService {

    private static final Duration ACTIVATION_TTL = Duration.ofHours(24);
    private static final Duration RESET_TTL = Duration.ofMinutes(30);
    private static final SecureRandom SECURE_RANDOM = new SecureRandom();

    private final UserActionTokenRepository tokenRepository;
    private final JwtService jwtService;
    private final EmailService emailService;
    private final String frontendBaseUrl;

    public AccountTokenService(
            UserActionTokenRepository tokenRepository,
            JwtService jwtService,
            EmailService emailService,
            @Value("${taskflow.frontend.base-url:http://localhost:5173}") String frontendBaseUrl) {
        this.tokenRepository = tokenRepository;
        this.jwtService = jwtService;
        this.emailService = emailService;
        this.frontendBaseUrl = frontendBaseUrl.endsWith("/")
                ? frontendBaseUrl.substring(0, frontendBaseUrl.length() - 1)
                : frontendBaseUrl;
    }

    @Transactional
    public void issueActivationInvite(User user) {
        String rawToken = issueToken(user, ActionTokenPurpose.ACTIVATE_ACCOUNT, ACTIVATION_TTL);
        String link = frontendBaseUrl + "/activate?token=" + URLEncoder.encode(rawToken, StandardCharsets.UTF_8);
        emailService.sendActivationEmail(user.getEmail(), user.getFullName(), link);
    }

    @Transactional
    public void issuePasswordReset(User user) {
        String rawToken = issueToken(user, ActionTokenPurpose.RESET_PASSWORD, RESET_TTL);
        String link = frontendBaseUrl + "/reset-password?token=" + URLEncoder.encode(rawToken, StandardCharsets.UTF_8);
        emailService.sendPasswordResetEmail(user.getEmail(), user.getFullName(), link);
    }

    @Transactional
    public UserActionToken verifyUsableToken(String rawToken, ActionTokenPurpose purpose) {
        if (rawToken == null || rawToken.isBlank()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_TOKEN", "Token is required");
        }
        String hash = jwtService.hashToken(rawToken.trim());
        UserActionToken token = tokenRepository.findByTokenHashAndPurpose(hash, purpose)
                .orElseThrow(() -> new ApiException(
                        HttpStatus.BAD_REQUEST,
                        "INVALID_TOKEN",
                        "This link is invalid or has already been replaced by a newer link."));

        if (token.isUsed()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "TOKEN_USED", "This link has already been used.");
        }
        if (token.isExpired()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "TOKEN_EXPIRED", "This link has expired. Please request a new one.");
        }
        return token;
    }

    @Transactional
    public void markUsed(UserActionToken token) {
        token.setUsedAt(Instant.now());
        tokenRepository.save(token);
    }

    private String issueToken(User user, ActionTokenPurpose purpose, Duration ttl) {
        // Keep only 1 unused link per user + purpose
        tokenRepository.deleteUnusedByUserIdAndPurpose(user.getId(), purpose);
        tokenRepository.flush();

        byte[] bytes = new byte[32];
        SECURE_RANDOM.nextBytes(bytes);
        String rawToken = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);

        UserActionToken entity = new UserActionToken();
        entity.setUser(user);
        entity.setTokenHash(jwtService.hashToken(rawToken));
        entity.setPurpose(purpose);
        entity.setExpiresAt(Instant.now().plus(ttl));
        tokenRepository.save(entity);
        return rawToken;
    }
}
