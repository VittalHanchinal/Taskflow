package com.taskflow.auth.controller;

import com.taskflow.auth.dto.*;
import com.taskflow.auth.security.AuthPrincipal;
import com.taskflow.auth.service.AuthService;
import jakarta.validation.Valid;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import com.taskflow.auth.service.AccessMetadataService;

@RestController
@RequestMapping("/api/v1/auth")
public class AuthController {

    private final AuthService authService;
    private final AccessMetadataService accessMetadataService;

    public AuthController(AuthService authService, AccessMetadataService accessMetadataService) {
        this.authService = authService;
        this.accessMetadataService = accessMetadataService;
    }

    @PostMapping("/login")
    public ResponseEntity<ApiResponse<AuthResponse>> login(@Valid @RequestBody LoginRequest request) {
        AuthService.AuthResult result = authService.login(request);
        return ResponseEntity.ok()
                .header(HttpHeaders.SET_COOKIE, result.refreshCookie().toString())
                .body(ApiResponse.ok("Login successful", result.response()));
    }

    @PostMapping("/refresh")
    public ResponseEntity<ApiResponse<AuthResponse>> refresh(
            @CookieValue(name = "${taskflow.jwt.cookie-name}", required = false) String refreshToken) {
        AuthService.AuthResult result = authService.refresh(refreshToken);
        return ResponseEntity.ok()
                .header(HttpHeaders.SET_COOKIE, result.refreshCookie().toString())
                .body(ApiResponse.ok("Token refreshed", result.response()));
    }

    @PostMapping("/logout")
    public ResponseEntity<ApiResponse<Void>> logout(
            @AuthenticationPrincipal AuthPrincipal principal,
            @CookieValue(name = "${taskflow.jwt.cookie-name}", required = false) String refreshToken) {
        ResponseCookie clearedCookie = authService.logout(principal, refreshToken);
        return ResponseEntity.ok()
                .header(HttpHeaders.SET_COOKIE, clearedCookie.toString())
                .body(ApiResponse.ok("Logged out successfully", null));
    }

    @GetMapping("/me")
    public ResponseEntity<ApiResponse<UserResponse>> getProfile(@AuthenticationPrincipal AuthPrincipal principal) {
        return ResponseEntity.ok(ApiResponse.ok(authService.getProfile(principal.userId())));
    }

    @GetMapping("/me/access")
    public ResponseEntity<ApiResponse<UserAccessResponse>> getMyAccess(
            @AuthenticationPrincipal AuthPrincipal principal) {
        return ResponseEntity.ok(ApiResponse.ok(accessMetadataService.getUserAccess(principal.userId())));
    }

    @PostMapping("/activate")
    public ResponseEntity<ApiResponse<Void>> activateAccount(
            @Valid @RequestBody SetPasswordWithTokenRequest request) {
        authService.activateAccount(request);
        return ResponseEntity.ok(ApiResponse.ok("Account activated successfully. You can now sign in.", null));
    }

    @PostMapping("/forgot-password")
    public ResponseEntity<ApiResponse<Void>> forgotPassword(
            @Valid @RequestBody ForgotPasswordRequest request) {
        authService.forgotPassword(request);
        return ResponseEntity.ok(ApiResponse.ok(
                "If an active account exists with that email, a password reset link has been sent.", null));
    }

    @PostMapping("/reset-password")
    public ResponseEntity<ApiResponse<Void>> resetPassword(
            @Valid @RequestBody SetPasswordWithTokenRequest request) {
        authService.resetPassword(request);
        return ResponseEntity.ok(ApiResponse.ok("Password reset successfully. Please sign in with your new password.", null));
    }
}
