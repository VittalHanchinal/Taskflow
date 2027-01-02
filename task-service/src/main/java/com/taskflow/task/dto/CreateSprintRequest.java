package com.taskflow.task.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;

public record CreateSprintRequest(
        @NotNull(message = "Project ID is required")
        Long projectId,

        @NotBlank(message = "Sprint name is required")
        @Size(max = 120, message = "Sprint name must not exceed 120 characters")
        String name,

        @Size(max = 500, message = "Sprint goal must not exceed 500 characters")
        String goal,

        @NotNull(message = "Start date is required")
        LocalDate startDate,

        @NotNull(message = "End date is required")
        LocalDate endDate
) {}
