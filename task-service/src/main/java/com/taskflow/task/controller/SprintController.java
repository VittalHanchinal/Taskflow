package com.taskflow.task.controller;

import com.taskflow.task.dto.ApiResponse;
import com.taskflow.task.dto.CreateSprintRequest;
import com.taskflow.task.dto.SprintResponse;
import com.taskflow.task.security.AuthPrincipal;
import com.taskflow.task.service.SprintService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1/tasks/sprints")
public class SprintController {

    private final SprintService sprintService;

    public SprintController(SprintService sprintService) {
        this.sprintService = sprintService;
    }

    @GetMapping("/project/{projectId}")
    @PreAuthorize("@perm.has('TASK_VIEW')")
    public ResponseEntity<ApiResponse<List<SprintResponse>>> listByProject(
            @PathVariable Long projectId,
            @AuthenticationPrincipal AuthPrincipal actor) {
        return ResponseEntity.ok(ApiResponse.ok(sprintService.listByProject(projectId, actor)));
    }

    @PostMapping
    @PreAuthorize("@perm.has('TASK_CREATE')")
    public ResponseEntity<ApiResponse<SprintResponse>> createSprint(
            @Valid @RequestBody CreateSprintRequest request,
            @AuthenticationPrincipal AuthPrincipal actor) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok("Sprint created", sprintService.createSprint(request, actor)));
    }

    @PostMapping("/{sprintId}/start")
    @PreAuthorize("@perm.has('TASK_CREATE')")
    public ResponseEntity<ApiResponse<SprintResponse>> startSprint(
            @PathVariable Long sprintId,
            @AuthenticationPrincipal AuthPrincipal actor) {
        return ResponseEntity.ok(ApiResponse.ok("Sprint started", sprintService.startSprint(sprintId, actor)));
    }

    @PostMapping("/{sprintId}/complete")
    @PreAuthorize("@perm.has('TASK_CREATE')")
    public ResponseEntity<ApiResponse<SprintResponse>> completeSprint(
            @PathVariable Long sprintId,
            @AuthenticationPrincipal AuthPrincipal actor) {
        return ResponseEntity.ok(ApiResponse.ok(
                "Sprint completed. Unfinished tasks returned to Backlog.",
                sprintService.completeSprint(sprintId, actor)));
    }

    @PatchMapping("/assign-task/{taskId}")
    @PreAuthorize("@perm.has('TASK_CREATE')")
    public ResponseEntity<ApiResponse<Void>> assignTaskToSprint(
            @PathVariable Long taskId,
            @RequestParam(required = false) Long sprintId,
            @AuthenticationPrincipal AuthPrincipal actor) {
        sprintService.assignTaskToSprint(taskId, sprintId, actor);
        return ResponseEntity.ok(ApiResponse.ok(
                sprintId == null ? "Task moved to Backlog" : "Task added to sprint", null));
    }

    @DeleteMapping("/{sprintId}")
    @PreAuthorize("@perm.has('TASK_CREATE')")
    public ResponseEntity<ApiResponse<Void>> deleteSprint(
            @PathVariable Long sprintId,
            @AuthenticationPrincipal AuthPrincipal actor) {
        sprintService.deleteSprint(sprintId, actor);
        return ResponseEntity.ok(ApiResponse.ok("Sprint deleted", null));
    }
}
