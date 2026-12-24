package com.taskflow.auth.service;

import com.taskflow.auth.dto.*;
import com.taskflow.auth.entity.Role;
import com.taskflow.auth.entity.User;
import com.taskflow.auth.exception.ApiException;
import com.taskflow.auth.mapper.UserMapper;
import com.taskflow.auth.repository.RefreshTokenRepository;
import com.taskflow.auth.repository.UserRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.Set;

@Service
public class UserService {

    private static final Set<String> ALLOWED_SORT_FIELDS = Set.of("id", "firstName", "lastName", "email", "role", "createdAt", "active");

    private final UserRepository userRepository;
    private final RefreshTokenRepository refreshTokenRepository;
    private final PasswordEncoder passwordEncoder;

    public UserService(UserRepository userRepository,
                       RefreshTokenRepository refreshTokenRepository,
                       PasswordEncoder passwordEncoder) {
        this.userRepository = userRepository;
        this.refreshTokenRepository = refreshTokenRepository;
        this.passwordEncoder = passwordEncoder;
    }

    @Transactional(readOnly = true)
    public PageResponse<UserResponse> listUsers(Role role, Boolean active, String search,
                                                int page, int size, String sortBy, String sortDir) {
        String safeSort = ALLOWED_SORT_FIELDS.contains(sortBy) ? sortBy : "createdAt";
        Sort.Direction direction = "asc".equalsIgnoreCase(sortDir) ? Sort.Direction.ASC : Sort.Direction.DESC;
        Pageable pageable = PageRequest.of(Math.max(0, page), Math.min(Math.max(1, size), 100), Sort.by(direction, safeSort));

        Page<User> result = userRepository.searchUsers(role, active, search == null ? null : search.trim(), pageable);
        return PageResponse.from(result.map(UserMapper::toResponse));
    }

    @Transactional(readOnly = true)
    public UserResponse getUserById(Long id) {
        return UserMapper.toResponse(findOrThrow(id));
    }

    @Transactional
    public UserResponse createUser(AdminCreateUserRequest request) {
        String normalizedEmail = request.email().trim().toLowerCase();
        if (userRepository.existsByEmailIgnoreCase(normalizedEmail)) {
            throw new ApiException(HttpStatus.CONFLICT, "EMAIL_ALREADY_EXISTS", "A user with this email already exists");
        }

        User user = new User();
        user.setFirstName(request.firstName().trim());
        user.setLastName(request.lastName().trim());
        user.setEmail(normalizedEmail);
        user.setPasswordHash(passwordEncoder.encode(request.password()));
        user.setRole(request.role());
        user.setJobTitle(trimToNull(request.jobTitle()));
        user.setPhone(trimToNull(request.phone()));
        user.setActive(true);
        return UserMapper.toResponse(userRepository.save(user));
    }

    @Transactional
    public UserResponse updateStatus(Long id, boolean active, Long actorId) {
        User user = findOrThrow(id);
        if (!active && user.getId().equals(actorId)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "SELF_DEACTIVATION_BLOCKED", "You cannot deactivate your own account");
        }
        user.setActive(active);
        if (!active) {
            user.incrementTokenVersion();
            refreshTokenRepository.revokeAllForUser(user.getId(), Instant.now());
        }
        return UserMapper.toResponse(userRepository.save(user));
    }

    @Transactional
    public UserResponse updateRole(Long id, Role newRole, Long actorId) {
        User user = findOrThrow(id);
        if (user.getId().equals(actorId) && newRole != Role.ADMIN) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "SELF_DEMOTION_BLOCKED", "You cannot remove your own ADMIN role");
        }
        user.setRole(newRole);
        user.incrementTokenVersion();
        refreshTokenRepository.revokeAllForUser(user.getId(), Instant.now());
        return UserMapper.toResponse(userRepository.save(user));
    }

    @Transactional(readOnly = true)
    public UserStatsResponse getStats() {
        long total = userRepository.count();
        long active = userRepository.countByActive(true);
        long admins = userRepository.countByRole(Role.ADMIN);
        long managers = userRepository.countByRole(Role.PROJECT_MANAGER);
        long employees = userRepository.countByRole(Role.EMPLOYEE);
        return new UserStatsResponse(total, active, total - active, admins, managers, employees);
    }

    @Transactional(readOnly = true)
    public UserSummaryResponse getSummary(Long id) {
        return UserMapper.toSummary(findOrThrow(id));
    }

    @Transactional(readOnly = true)
    public List<UserSummaryResponse> getSummariesBatch(List<Long> ids) {
        return userRepository.findByIdIn(ids).stream()
                .map(UserMapper::toSummary)
                .toList();
    }

    @Transactional(readOnly = true)
    public UserTokenStateResponse getTokenState(Long id) {
        User user = findOrThrow(id);
        return new UserTokenStateResponse(user.getId(), user.getRole(), user.isActive(), user.getTokenVersion());
    }

    private User findOrThrow(Long id) {
        return userRepository.findById(id)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "USER_NOT_FOUND", "User not found with id: " + id));
    }

    private String trimToNull(String value) {
        if (value == null) return null;
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }
}
