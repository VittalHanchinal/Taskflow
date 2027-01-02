package com.taskflow.project.dto;

import java.time.Instant;
import java.util.List;

public record TeamResponse(
        Long id,
        String name,
        String description,
        Long leadId,
        String leadName,
        long memberCount,
        long projectCount,
        List<TeamMemberResponse> members,
        List<AssignedProjectSummary> assignedProjects,
        Long createdBy,
        Instant createdAt,
        Instant updatedAt
) {}
