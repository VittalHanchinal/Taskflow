package com.taskflow.project.repository;

import com.taskflow.project.entity.ProjectAuditLog;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface ProjectAuditLogRepository extends JpaRepository<ProjectAuditLog, Long> {

    List<ProjectAuditLog> findByProjectIdOrderByCreatedAtDesc(Long projectId);
}
