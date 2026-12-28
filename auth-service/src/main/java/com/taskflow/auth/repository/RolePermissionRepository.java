package com.taskflow.auth.repository;

import com.taskflow.auth.entity.Permission;
import com.taskflow.auth.entity.RolePermission;
import com.taskflow.auth.entity.RolePermissionId;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface RolePermissionRepository extends JpaRepository<RolePermission, RolePermissionId> {

    @Query("SELECT rp.permission FROM RolePermission rp WHERE rp.role.id = :roleId AND rp.permission.active = true ORDER BY rp.permission.sortOrder ASC")
    List<Permission> findActivePermissionsByRoleId(@Param("roleId") Long roleId);

    @Query("SELECT rp.permission.id FROM RolePermission rp WHERE rp.role.id = :roleId")
    List<Long> findPermissionIdsByRoleId(@Param("roleId") Long roleId);

    @Modifying
    @Query("DELETE FROM RolePermission rp WHERE rp.role.id = :roleId")
    void deleteByRoleId(@Param("roleId") Long roleId);
}