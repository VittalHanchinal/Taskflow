package com.taskflow.project.repository;

import com.taskflow.project.entity.Project;
import com.taskflow.project.entity.ProjectStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface ProjectRepository extends JpaRepository<Project, Long> {

    boolean existsByProjectCodeIgnoreCase(String projectCode);

    long countByStatus(ProjectStatus status);

    long countByManagerId(Long managerId);

    long countByManagerIdAndStatus(Long managerId, ProjectStatus status);

    @Query("""
            SELECT p FROM Project p
            WHERE (:status IS NULL OR p.status = :status)
              AND (:search IS NULL OR :search = ''
                   OR LOWER(p.name) LIKE LOWER(CONCAT('%', :search, '%'))
                   OR LOWER(p.projectCode) LIKE LOWER(CONCAT('%', :search, '%')))
              AND (:isAdmin = true
                   OR p.managerId = :userId
                   OR EXISTS (SELECT 1 FROM ProjectMember pm WHERE pm.project = p AND pm.userId = :userId))
            """)
    Page<Project> searchAccessible(
            @Param("userId") Long userId,
            @Param("isAdmin") boolean isAdmin,
            @Param("status") ProjectStatus status,
            @Param("search") String search,
            Pageable pageable
    );

    @Query("""
            SELECT p.id FROM Project p
            WHERE p.managerId = :userId
               OR EXISTS (SELECT 1 FROM ProjectMember pm WHERE pm.project = p AND pm.userId = :userId)
            """)
    List<Long> findAccessibleProjectIds(@Param("userId") Long userId);

    @Query("""
            SELECT DISTINCT p FROM Project p
            LEFT JOIN ProjectMember pm ON pm.project = p AND pm.userId = :userId
            WHERE p.managerId = :userId OR pm.userId = :userId
            ORDER BY p.updatedAt DESC
            """)
    List<Project> findAssignedProjects(@Param("userId") Long userId);
}
