package com.taskflow.auth.repository;

import com.taskflow.auth.entity.UserPermissionOverride;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface UserPermissionOverrideRepository extends JpaRepository<UserPermissionOverride, Long> {

    @Query("SELECT o FROM UserPermissionOverride o JOIN FETCH o.permission p WHERE o.user.id = :userId AND p.active = true")
    List<UserPermissionOverride> findActiveByUserId(@Param("userId") Long userId);

    @Query("SELECT o FROM UserPermissionOverride o JOIN FETCH o.user u JOIN FETCH o.permission p ORDER BY o.createdAt DESC")
    List<UserPermissionOverride> findAllWithDetails();

    @Query("SELECT o FROM UserPermissionOverride o JOIN FETCH o.user u JOIN FETCH o.permission p WHERE u.id = :userId ORDER BY o.createdAt DESC")
    List<UserPermissionOverride> findAllWithDetailsByUserId(@Param("userId") Long userId);

    Optional<UserPermissionOverride> findByUserIdAndPermissionId(Long userId, Long permissionId);

    void deleteByUserIdAndPermissionId(Long userId, Long permissionId);
}
