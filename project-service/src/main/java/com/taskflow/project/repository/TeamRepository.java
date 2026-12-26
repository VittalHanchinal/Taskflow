package com.taskflow.project.repository;

import com.taskflow.project.entity.Team;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface TeamRepository extends JpaRepository<Team, Long> {

    boolean existsByNameIgnoreCase(String name);

    @Query("""
            SELECT t FROM Team t
            WHERE (:isAdminOrPm = true
                   OR t.leadId = :userId
                   OR EXISTS (SELECT 1 FROM TeamMember tm WHERE tm.team = t AND tm.userId = :userId))
              AND (:search IS NULL OR :search = ''
                   OR LOWER(t.name) LIKE LOWER(CONCAT('%', :search, '%')))
            ORDER BY t.updatedAt DESC
            """)
    List<Team> findAccessibleTeams(
            @Param("userId") Long userId,
            @Param("isAdminOrPm") boolean isAdminOrPm,
            @Param("search") String search
    );
}
