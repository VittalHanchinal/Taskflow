package com.taskflow.task.dto;

import com.taskflow.task.entity.TaskPriority;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;

public record UpdateTaskRequest(
        @NotBlank(message = "Task title is required")
        @Size(max = 180)
        String title,

        @Size(max = 5000)
        String description,

        @NotNull(message = "Priority is required")
        TaskPriority priority,

        @NotNull(message = "Start date is required")
        LocalDate startDate,

        @NotNull(message = "Due date is required")
        LocalDate dueDate
) {}
