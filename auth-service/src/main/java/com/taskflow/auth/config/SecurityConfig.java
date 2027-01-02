package com.taskflow.auth.config;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.taskflow.auth.dto.ApiResponse;
import com.taskflow.auth.security.GatewaySecretFilter;
import com.taskflow.auth.security.InternalKeyFilter;
import com.taskflow.auth.security.JwtAuthenticationFilter;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.MediaType;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;

@Configuration
@EnableMethodSecurity
public class SecurityConfig {

        @Bean
        public PasswordEncoder passwordEncoder() {
                return new BCryptPasswordEncoder(12);
        }

        @Bean
        public SecurityFilterChain securityFilterChain(HttpSecurity http,
                        GatewaySecretFilter gatewaySecretFilter,
                        InternalKeyFilter internalKeyFilter,
                        JwtAuthenticationFilter jwtAuthenticationFilter,
                        ObjectMapper objectMapper) throws Exception {
                return http
                                .csrf(AbstractHttpConfigurer::disable)
                                .sessionManagement(sm -> sm.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                                .exceptionHandling(ex -> ex
                                                .authenticationEntryPoint((req, res, authEx) -> {
                                                        res.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
                                                        res.setContentType(MediaType.APPLICATION_JSON_VALUE);
                                                        objectMapper.writeValue(res.getWriter(),
                                                                        ApiResponse.error("UNAUTHORIZED",
                                                                                        "Authentication required",
                                                                                        req.getRequestURI()));
                                                })
                                                .accessDeniedHandler((req, res, deniedEx) -> {
                                                        res.setStatus(HttpServletResponse.SC_FORBIDDEN);
                                                        res.setContentType(MediaType.APPLICATION_JSON_VALUE);
                                                        objectMapper.writeValue(res.getWriter(),
                                                                        ApiResponse.error("FORBIDDEN",
                                                                                        "Insufficient permissions",
                                                                                        req.getRequestURI()));
                                                }))
                                .authorizeHttpRequests(auth -> auth
                                                .requestMatchers(
                                                                "/api/v1/auth/login",
                                                                "/api/v1/auth/refresh",
                                                                "/api/v1/auth/activate",
                                                                "/api/v1/auth/forgot-password",
                                                                "/api/v1/auth/reset-password",
                                                                "/actuator/health",
                                                                "/actuator/info",
                                                                "/internal/**")
                                                .permitAll()
                                                .anyRequest().authenticated())
                                .addFilterBefore(internalKeyFilter, UsernamePasswordAuthenticationFilter.class)
                                .addFilterBefore(gatewaySecretFilter, UsernamePasswordAuthenticationFilter.class)
                                .addFilterBefore(jwtAuthenticationFilter, UsernamePasswordAuthenticationFilter.class)
                                .build();
        }
}
