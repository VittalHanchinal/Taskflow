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
        List<TeamMemberResponse> members,
        Long createdBy,
        Instant createdAt,
        Instant updatedAt
) {}
