package com.taskflow.project.dto;

import com.taskflow.project.entity.ProjectStatus;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;

public record CreateProjectRequest(
        @NotBlank(message = "Project code is required")
        @Size(max = 32, message = "Project code must not exceed 32 characters")
        String projectCode,

        @NotBlank(message = "Project name is required")
        @Size(max = 150, message = "Project name must not exceed 150 characters")
        String name,

        @Size(max = 4000, message = "Description is too long")
        String description,

        @NotNull(message = "Start date is required")
        LocalDate startDate,

        @NotNull(message = "End date is required")
        LocalDate endDate,

        ProjectStatus status,

        /** Required when ADMIN creates a project; ignored for PROJECT_MANAGER (assigned to self). */
        Long managerId
) {}
