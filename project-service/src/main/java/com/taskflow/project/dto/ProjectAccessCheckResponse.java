package com.taskflow.project.dto;

import com.taskflow.project.entity.ProjectStatus;
import java.util.List;

public record ProjectAccessCheckResponse(
        Long projectId,
        String projectCode,
        String projectName,
        ProjectStatus status,
        Long managerId,
        List<Long> memberIds
) {}
