package com.taskflow.auth.service;

import com.taskflow.auth.config.JwtProperties;
import com.taskflow.auth.dto.*;
import com.taskflow.auth.entity.RefreshToken;
import com.taskflow.auth.entity.RevokedAccessToken;
import com.taskflow.auth.entity.Role;
import com.taskflow.auth.entity.User;
import com.taskflow.auth.exception.ApiException;
import com.taskflow.auth.mapper.UserMapper;
import com.taskflow.auth.repository.RefreshTokenRepository;
import com.taskflow.auth.repository.RevokedAccessTokenRepository;
import com.taskflow.auth.repository.UserRepository;
import com.taskflow.auth.security.AuthPrincipal;
import com.taskflow.auth.security.JwtService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseCookie;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.DisabledException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;

@Service
public class AuthService {

    public record AuthResult(AuthResponse response, ResponseCookie refreshCookie) {}

    private final UserRepository userRepository;
    private final RefreshTokenRepository refreshTokenRepository;
    private final RevokedAccessTokenRepository revokedAccessTokenRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final JwtProperties jwtProperties;

    public AuthService(UserRepository userRepository,
                       RefreshTokenRepository refreshTokenRepository,
                       RevokedAccessTokenRepository revokedAccessTokenRepository,
                       PasswordEncoder passwordEncoder,
                       JwtService jwtService,
                       JwtProperties jwtProperties) {
        this.userRepository = userRepository;
        this.refreshTokenRepository = refreshTokenRepository;
        this.revokedAccessTokenRepository = revokedAccessTokenRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
        this.jwtProperties = jwtProperties;
    }

    @Transactional
    public AuthResult register(RegisterRequest request) {
        String normalizedEmail = request.email().trim().toLowerCase();
        if (userRepository.existsByEmailIgnoreCase(normalizedEmail)) {
            throw new ApiException(HttpStatus.CONFLICT, "EMAIL_ALREADY_EXISTS", "An account with this email already exists");
        }

        User user = new User();
        user.setFirstName(request.firstName().trim());
        user.setLastName(request.lastName().trim());
        user.setEmail(normalizedEmail);
        user.setPasswordHash(passwordEncoder.encode(request.password()));
        // Never trust role from client; self-registration always creates EMPLOYEE.
        user.setRole(Role.EMPLOYEE);
        user.setJobTitle(trimToNull(request.jobTitle()));
        user.setPhone(trimToNull(request.phone()));
        user.setActive(true);
        user.setLastLoginAt(Instant.now());

        User saved = userRepository.save(user);
        return issueSession(saved);
    }

    @Transactional
    public AuthResult login(LoginRequest request) {
        String normalizedEmail = request.email().trim().toLowerCase();
        User user = userRepository.findByEmailIgnoreCase(normalizedEmail)
                .orElseThrow(() -> new BadCredentialsException("Invalid email or password"));

        if (!passwordEncoder.matches(request.password(), user.getPasswordHash())) {
            throw new BadCredentialsException("Invalid email or password");
        }
        if (!user.isActive()) {
            throw new DisabledException("Account is deactivated");
        }

        user.setLastLoginAt(Instant.now());
        userRepository.save(user);
        return issueSession(user);
    }

    @Transactional
    public AuthResult refresh(String rawRefreshToken) {
        if (rawRefreshToken == null || rawRefreshToken.isBlank()) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "MISSING_REFRESH_TOKEN", "Refresh token is required");
        }
        String hash = jwtService.hashToken(rawRefreshToken);
        RefreshToken existing = refreshTokenRepository.findByTokenHash(hash)
                .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "INVALID_REFRESH_TOKEN", "Invalid refresh token"));

        if (existing.isRevoked() || existing.isExpired()) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "EXPIRED_REFRESH_TOKEN", "Refresh token has expired or been revoked");
        }

        User user = existing.getUser();
        if (!user.isActive()) {
            existing.setRevoked(true);
            existing.setRevokedAt(Instant.now());
            refreshTokenRepository.save(existing);
            throw new ApiException(HttpStatus.FORBIDDEN, "ACCOUNT_DEACTIVATED", "Your account has been deactivated");
        }

        // Rotate refresh token on every use
        existing.setRevoked(true);
        existing.setRevokedAt(Instant.now());
        refreshTokenRepository.save(existing);

        return issueSession(user);
    }

    @Transactional
    public ResponseCookie logout(AuthPrincipal principal, String rawRefreshToken) {
        if (principal != null && principal.jti() != null && !revokedAccessTokenRepository.existsByJti(principal.jti())) {
            userRepository.findById(principal.userId()).ifPresent(user -> {
                RevokedAccessToken revoked = new RevokedAccessToken();
                revoked.setJti(principal.jti());
                revoked.setUser(user);
                revoked.setExpiresAt(principal.expiresAt());
                revokedAccessTokenRepository.save(revoked);
            });
        }

        if (rawRefreshToken != null && !rawRefreshToken.isBlank()) {
            String hash = jwtService.hashToken(rawRefreshToken);
            refreshTokenRepository.findByTokenHash(hash).ifPresent(rt -> {
                if (!rt.isRevoked()) {
                    rt.setRevoked(true);
                    rt.setRevokedAt(Instant.now());
                    refreshTokenRepository.save(rt);
                }
            });
        }

        return buildClearCookie();
    }

    @Transactional(readOnly = true)
    public UserResponse getProfile(Long userId) {
        User user = findUserOrThrow(userId);
        return UserMapper.toResponse(user);
    }

    @Transactional
    public UserResponse updateProfile(Long userId, UpdateProfileRequest request) {
        User user = findUserOrThrow(userId);
        user.setFirstName(request.firstName().trim());
        user.setLastName(request.lastName().trim());
        user.setJobTitle(trimToNull(request.jobTitle()));
        user.setPhone(trimToNull(request.phone()));
        return UserMapper.toResponse(userRepository.save(user));
    }

    @Transactional
    public ResponseCookie changePassword(Long userId, ChangePasswordRequest request) {
        User user = findUserOrThrow(userId);
        if (!passwordEncoder.matches(request.currentPassword(), user.getPasswordHash())) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_CURRENT_PASSWORD", "Current password is incorrect");
        }
        if (passwordEncoder.matches(request.newPassword(), user.getPasswordHash())) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "SAME_PASSWORD", "New password must be different from current password");
        }
        user.setPasswordHash(passwordEncoder.encode(request.newPassword()));
        user.incrementTokenVersion();
        userRepository.save(user);
        refreshTokenRepository.revokeAllForUser(user.getId(), Instant.now());
        return buildClearCookie();
    }

    private AuthResult issueSession(User user) {
        String accessToken = jwtService.generateAccessToken(user);
        String rawRefreshToken = jwtService.generateOpaqueRefreshToken();

        RefreshToken refreshToken = new RefreshToken();
        refreshToken.setUser(user);
        refreshToken.setTokenHash(jwtService.hashToken(rawRefreshToken));
        refreshToken.setExpiresAt(Instant.now().plusMillis(jwtService.getRefreshExpirationMs()));
        refreshTokenRepository.save(refreshToken);

        ResponseCookie cookie = ResponseCookie.from(jwtProperties.cookieName(), rawRefreshToken)
                .httpOnly(true)
                .secure(jwtProperties.cookieSecure())
                .path(jwtProperties.cookiePath())
                .sameSite(jwtProperties.cookieSameSite())
                .maxAge(Duration.ofMillis(jwtService.getRefreshExpirationMs()))
                .build();

        AuthResponse response = new AuthResponse(
                accessToken,
                "Bearer",
                jwtService.getAccessExpirationSeconds(),
                UserMapper.toResponse(user)
        );
        return new AuthResult(response, cookie);
    }

    public ResponseCookie buildClearCookie() {
        return ResponseCookie.from(jwtProperties.cookieName(), "")
                .httpOnly(true)
                .secure(jwtProperties.cookieSecure())
                .path(jwtProperties.cookiePath())
                .sameSite(jwtProperties.cookieSameSite())
                .maxAge(Duration.ZERO)
                .build();
    }

    private User findUserOrThrow(Long userId) {
        return userRepository.findById(userId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "USER_NOT_FOUND", "User not found"));
    }

    private String trimToNull(String value) {
        if (value == null) return null;
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }
}
