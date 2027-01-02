package com.taskflow.project.controller;

import com.taskflow.project.dto.*;
import com.taskflow.project.entity.ProjectStatus;
import com.taskflow.project.security.AuthPrincipal;
import com.taskflow.project.service.ProjectService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1/projects")
public class ProjectController {

    private final ProjectService projectService;

    public ProjectController(ProjectService projectService) {
        this.projectService = projectService;
    }

    @PostMapping
    @PreAuthorize("@perm.has('PROJECT_CREATE')")
    public ResponseEntity<ApiResponse<ProjectResponse>> createProject(
            @Valid @RequestBody CreateProjectRequest request,
            @AuthenticationPrincipal AuthPrincipal actor) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok("Project created successfully", projectService.createProject(request, actor)));
    }

    @GetMapping
    @PreAuthorize("@perm.has('PROJECT_VIEW')")
    public ResponseEntity<ApiResponse<PageResponse<ProjectResponse>>> listProjects(
            @RequestParam(required = false) ProjectStatus status,
            @RequestParam(required = false) String search,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size,
            @RequestParam(defaultValue = "updatedAt") String sortBy,
            @RequestParam(defaultValue = "desc") String sortDir,
            @AuthenticationPrincipal AuthPrincipal actor) {
        return ResponseEntity.ok(ApiResponse.ok(
                projectService.listProjects(status, search, page, size, sortBy, sortDir, actor)));
    }

    @GetMapping("/my")
    @PreAuthorize("@perm.has('PROJECT_VIEW')")
    public ResponseEntity<ApiResponse<List<ProjectResponse>>> getMyProjects(
            @AuthenticationPrincipal AuthPrincipal actor) {
        return ResponseEntity.ok(ApiResponse.ok(projectService.getMyProjects(actor)));
    }

    @GetMapping("/stats")
    @PreAuthorize("@perm.has('PROJECT_VIEW')")
    public ResponseEntity<ApiResponse<ProjectStatsResponse>> getStats(
            @AuthenticationPrincipal AuthPrincipal actor) {
        return ResponseEntity.ok(ApiResponse.ok(projectService.getStats(actor)));
    }

    @GetMapping("/{id}")
    @PreAuthorize("@perm.has('PROJECT_VIEW')")
    public ResponseEntity<ApiResponse<ProjectResponse>> getProject(
            @PathVariable Long id,
            @AuthenticationPrincipal AuthPrincipal actor) {
        return ResponseEntity.ok(ApiResponse.ok(projectService.getProjectById(id, actor)));
    }

    @PutMapping("/{id}")
    @PreAuthorize("@perm.has('PROJECT_EDIT')")
    public ResponseEntity<ApiResponse<ProjectResponse>> updateProject(
            @PathVariable Long id,
            @Valid @RequestBody UpdateProjectRequest request,
            @AuthenticationPrincipal AuthPrincipal actor) {
        return ResponseEntity
                .ok(ApiResponse.ok("Project updated successfully", projectService.updateProject(id, request, actor)));
    }

    @PatchMapping("/{id}/manager")
    @PreAuthorize("@perm.has('PROJECT_ASSIGN_PM')")
    public ResponseEntity<ApiResponse<ProjectResponse>> assignManager(
            @PathVariable Long id,
            @Valid @RequestBody AssignManagerRequest request,
            @AuthenticationPrincipal AuthPrincipal actor) {
        return ResponseEntity.ok(ApiResponse.ok(
                "Project manager assigned successfully",
                projectService.assignManager(id, request.managerId(), actor)));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("@perm.has('PROJECT_DELETE')")
    public ResponseEntity<ApiResponse<Void>> deleteProject(
            @PathVariable Long id,
            @AuthenticationPrincipal AuthPrincipal actor) {
        projectService.deleteProject(id, actor);
        return ResponseEntity.ok(ApiResponse.ok("Project deleted successfully", null));
    }

    @GetMapping("/{id}/members")
    @PreAuthorize("@perm.has('PROJECT_VIEW')")
    public ResponseEntity<ApiResponse<List<ProjectMemberResponse>>> getMembers(
            @PathVariable Long id,
            @AuthenticationPrincipal AuthPrincipal actor) {
        return ResponseEntity.ok(ApiResponse.ok(projectService.getMembers(id, actor)));
    }

    @PostMapping("/{id}/members")
    @PreAuthorize("@perm.has('PROJECT_MEMBER_MANAGE')")
    public ResponseEntity<ApiResponse<ProjectMemberResponse>> addMember(
            @PathVariable Long id,
            @Valid @RequestBody AddProjectMemberRequest request,
            @AuthenticationPrincipal AuthPrincipal actor) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok("Member added to project", projectService.addMember(id, request, actor)));
    }

    @DeleteMapping("/{id}/members/{userId}")
    @PreAuthorize("@perm.has('PROJECT_MEMBER_MANAGE')")
    public ResponseEntity<ApiResponse<Void>> removeMember(
            @PathVariable Long id,
            @PathVariable Long userId,
            @AuthenticationPrincipal AuthPrincipal actor) {
        projectService.removeMember(id, userId, actor);
        return ResponseEntity.ok(ApiResponse.ok("Member removed from project", null));
    }

    @GetMapping("/{id}/audit")
    @PreAuthorize("@perm.has('PROJECT_EDIT')")
    public ResponseEntity<ApiResponse<List<ProjectAuditResponse>>> getAuditLogs(
            @PathVariable Long id,
            @AuthenticationPrincipal AuthPrincipal actor) {
        return ResponseEntity.ok(ApiResponse.ok(projectService.getAuditLogs(id, actor)));
    }
}
