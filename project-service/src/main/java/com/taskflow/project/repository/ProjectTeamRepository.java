package com.taskflow.project.repository;

import com.taskflow.project.entity.ProjectTeam;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface ProjectTeamRepository extends JpaRepository<ProjectTeam, Long> {

    boolean existsByProjectIdAndTeamId(Long projectId, Long teamId);

    Optional<ProjectTeam> findByProjectIdAndTeamId(Long projectId, Long teamId);

    List<ProjectTeam> findByTeamIdOrderByAssignedAtDesc(Long teamId);

    List<ProjectTeam> findByProjectIdOrderByAssignedAtDesc(Long projectId);

    long countByTeamId(Long teamId);

    long countByProjectId(Long projectId);
}
