package com.taskflow.auth.repository;

import com.taskflow.auth.entity.Permission;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface PermissionRepository extends JpaRepository<Permission, Long> {

    Optional<Permission> findByCode(String code);

    List<Permission> findByActiveTrueOrderBySortOrderAsc();

    List<Permission> findByIdIn(Collection<Long> ids);

    List<Permission> findByActiveTrueAndTypeOrderBySortOrderAsc(String type);
}