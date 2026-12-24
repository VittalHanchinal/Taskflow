package com.taskflow.project.controller;

import com.taskflow.project.dto.ProjectAccessCheckResponse;
import com.taskflow.project.dto.TaskSummarySyncRequest;
import com.taskflow.project.service.ProjectService;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/**
 * Internal-only endpoints called by Task Service via OpenFeign.
 * Blocked externally by the API Gateway and protected by InternalKeyFilter.
 */
@RestController
@RequestMapping("/internal/projects")
public class InternalProjectController {

    private final ProjectService projectService;

    public InternalProjectController(ProjectService projectService) {
        this.projectService = projectService;
    }

    @GetMapping("/{id}/access-check")
    public ProjectAccessCheckResponse getAccessCheck(@PathVariable Long id) {
        return projectService.getAccessCheck(id);
    }

    @GetMapping("/accessible")
    public List<Long> getAccessibleProjectIds(@RequestParam Long userId, @RequestParam String role) {
        return projectService.getAccessibleProjectIds(userId, role);
    }

    @PostMapping("/{id}/task-summary")
    public void syncTaskSummary(@PathVariable Long id, @Valid @RequestBody TaskSummarySyncRequest request) {
        projectService.syncTaskSummary(id, request);
    }
}
