package com.taskflow.project.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.util.List;

public record CreateTeamRequest(
        @NotBlank(message = "Team name is required")
        @Size(max = 120, message = "Team name must not exceed 120 characters")
        String name,

        @Size(max = 2000, message = "Description is too long")
        String description,

        Long leadId,

        List<Long> memberIds
) {}
