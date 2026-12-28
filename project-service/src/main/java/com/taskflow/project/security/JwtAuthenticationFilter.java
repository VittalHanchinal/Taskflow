package com.taskflow.project.security;

import com.taskflow.project.client.AuthServiceClient;
import com.taskflow.project.dto.UserAccessDto;
import feign.FeignException;
import io.jsonwebtoken.JwtException;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpHeaders;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.authentication.WebAuthenticationDetailsSource;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

@Component
public class JwtAuthenticationFilter extends OncePerRequestFilter {

    private static final Logger log = LoggerFactory.getLogger(JwtAuthenticationFilter.class);

    private final JwtTokenVerifier tokenVerifier;
    private final AuthServiceClient authServiceClient;

    public JwtAuthenticationFilter(JwtTokenVerifier tokenVerifier, AuthServiceClient authServiceClient) {
        this.tokenVerifier = tokenVerifier;
        this.authServiceClient = authServiceClient;
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        String uri = request.getRequestURI();
        return uri.startsWith("/internal/") || uri.startsWith("/actuator/");
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain) throws ServletException, IOException {
        String header = request.getHeader(HttpHeaders.AUTHORIZATION);
        if (header == null || !header.startsWith("Bearer ")) {
            filterChain.doFilter(request, response);
            return;
        }

        String token = header.substring(7).trim();
        try {
            AuthPrincipal principal = tokenVerifier.verify(token);

            UserAccessDto access = null;
            try {
                access = authServiceClient.getUserAccess(principal.userId());
            } catch (FeignException ex) {
                log.warn("Could not load access metadata for user {}: {}", principal.userId(), ex.getMessage());
            }

            if (access != null && (!access.active() || access.tokenVersion() != principal.tokenVersion())) {
                SecurityContextHolder.clearContext();
                filterChain.doFilter(request, response);
                return;
            }

            String effectiveRole = access != null ? access.role() : principal.role();
            Set<String> perms = (access != null && access.permissions() != null)
                    ? new HashSet<>(access.permissions())
                    : Set.of();

            AuthPrincipal verified = new AuthPrincipal(
                    principal.userId(),
                    principal.email(),
                    effectiveRole,
                    principal.fullName(),
                    principal.tokenVersion(),
                    perms);

            UsernamePasswordAuthenticationToken auth = new UsernamePasswordAuthenticationToken(
                    verified,
                    null,
                    List.of(new SimpleGrantedAuthority("ROLE_" + effectiveRole)));
            auth.setDetails(new WebAuthenticationDetailsSource().buildDetails(request));
            SecurityContextHolder.getContext().setAuthentication(auth);
        } catch (JwtException | IllegalArgumentException ex) {
            SecurityContextHolder.clearContext();
        }

        filterChain.doFilter(request, response);
    }
}