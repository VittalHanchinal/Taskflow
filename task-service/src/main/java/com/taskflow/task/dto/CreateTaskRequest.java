package com.taskflow.task.dto;

import com.taskflow.task.entity.TaskPriority;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;

public record CreateTaskRequest(
                @NotNull(message = "Project ID is required") Long projectId,

                @NotBlank(message = "Task title is required") @Size(max = 180, message = "Task title must not exceed 180 characters") String title,

                @Size(max = 5000, message = "Description is too long") String description,

                // Optional: leave null to place task in Unassigned pool so project members can
                // Pick it
                Long assigneeId,

                // Optional: defaults to creator / Project Manager
                Long reviewerId,

                // Optional: set when creating a subtask under a parent task
                Long parentTaskId,

                @NotNull(message = "Priority is required") TaskPriority priority,

                @NotNull(message = "Start date is required") LocalDate startDate,

                @NotNull(message = "Due date is required") LocalDate dueDate) {
}
