package com.taskflow.task.controller;

import com.taskflow.task.dto.*;
import com.taskflow.task.entity.TaskPriority;
import com.taskflow.task.entity.TaskStatus;
import com.taskflow.task.scheduler.OverdueTaskScheduler;
import com.taskflow.task.security.AuthPrincipal;
import com.taskflow.task.service.AnalyticsService;
import com.taskflow.task.service.TaskService;
import jakarta.validation.Valid;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/tasks")
public class TaskController {

    private final TaskService taskService;
    private final AnalyticsService analyticsService;
    private final OverdueTaskScheduler overdueTaskScheduler;

    public TaskController(TaskService taskService,
            AnalyticsService analyticsService,
            OverdueTaskScheduler overdueTaskScheduler) {
        this.taskService = taskService;
        this.analyticsService = analyticsService;
        this.overdueTaskScheduler = overdueTaskScheduler;
    }

    @PostMapping
    @PreAuthorize("@perm.has('TASK_CREATE')")
    public ResponseEntity<ApiResponse<TaskResponse>> createTask(
            @Valid @RequestBody CreateTaskRequest request,
            @AuthenticationPrincipal AuthPrincipal actor) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok("Task created successfully", taskService.createTask(request, actor)));
    }

    @GetMapping
    @PreAuthorize("@perm.has('TASK_VIEW')")
    public ResponseEntity<ApiResponse<PageResponse<TaskResponse>>> listTasks(
            @RequestParam(required = false) Long projectId,
            @RequestParam(required = false) Long assigneeId,
            @RequestParam(required = false) TaskStatus status,
            @RequestParam(required = false) TaskPriority priority,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate dueFrom,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate dueTo,
            @RequestParam(required = false) Boolean overdueOnly,
            @RequestParam(required = false) String search,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size,
            @RequestParam(defaultValue = "updatedAt") String sortBy,
            @RequestParam(defaultValue = "desc") String sortDir,
            @AuthenticationPrincipal AuthPrincipal actor) {
        return ResponseEntity.ok(ApiResponse.ok(
                taskService.listTasks(projectId, assigneeId, status, priority, dueFrom, dueTo, overdueOnly, search,
                        page, size, sortBy, sortDir, actor)));
    }

    @GetMapping("/my")
    @PreAuthorize("@perm.has('TASK_VIEW')")
    public ResponseEntity<ApiResponse<PageResponse<TaskResponse>>> getMyTasks(
            @RequestParam(required = false) TaskStatus status,
            @RequestParam(required = false) TaskPriority priority,
            @RequestParam(required = false) Boolean overdueOnly,
            @RequestParam(required = false) String search,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size,
            @RequestParam(defaultValue = "dueDate") String sortBy,
            @RequestParam(defaultValue = "asc") String sortDir,
            @AuthenticationPrincipal AuthPrincipal actor) {
        return ResponseEntity.ok(ApiResponse.ok(
                taskService.getMyTasks(status, priority, overdueOnly, search, page, size, sortBy, sortDir, actor)));
    }

    @GetMapping("/overdue")
    @PreAuthorize("@perm.has('TASK_VIEW')")
    public ResponseEntity<ApiResponse<PageResponse<TaskResponse>>> getOverdueTasks(
            @RequestParam(required = false) Long projectId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size,
            @AuthenticationPrincipal AuthPrincipal actor) {
        return ResponseEntity.ok(ApiResponse.ok(
                taskService.listTasks(projectId, null, null, null, null, null, true, null, page, size, "dueDate", "asc",
                        actor)));
    }

    @GetMapping("/{id}")
    @PreAuthorize("@perm.has('TASK_VIEW')")
    public ResponseEntity<ApiResponse<TaskResponse>> getTask(
            @PathVariable Long id,
            @AuthenticationPrincipal AuthPrincipal actor) {
        return ResponseEntity.ok(ApiResponse.ok(taskService.getTaskById(id, actor)));
    }

    @PutMapping("/{id}")
    @PreAuthorize("@perm.has('TASK_EDIT')")
    public ResponseEntity<ApiResponse<TaskResponse>> updateTask(
            @PathVariable Long id,
            @Valid @RequestBody UpdateTaskRequest request,
            @AuthenticationPrincipal AuthPrincipal actor) {
        return ResponseEntity
                .ok(ApiResponse.ok("Task updated successfully", taskService.updateTask(id, request, actor)));
    }

    @PatchMapping("/{id}/assign")
    @PreAuthorize("@perm.has('TASK_EDIT')")
    public ResponseEntity<ApiResponse<TaskResponse>> reassignTask(
            @PathVariable Long id,
            @Valid @RequestBody ReassignTaskRequest request,
            @AuthenticationPrincipal AuthPrincipal actor) {
        return ResponseEntity.ok(ApiResponse.ok("Task reassigned successfully",
                taskService.reassignTask(id, request.assigneeId(), actor)));
    }

    @PostMapping("/{id}/claim")
    @PreAuthorize("@perm.has('TASK_UPDATE_STATUS')")
    public ResponseEntity<ApiResponse<TaskResponse>> claimTask(
            @PathVariable Long id,
            @AuthenticationPrincipal AuthPrincipal actor) {
        return ResponseEntity.ok(ApiResponse.ok("Task claimed and moved to IN_PROGRESS",
                taskService.claimTask(id, actor)));
    }

    @PatchMapping("/{id}/reviewer")
    @PreAuthorize("@perm.has('TASK_EDIT') or @perm.has('TASK_APPROVE')")
    public ResponseEntity<ApiResponse<TaskResponse>> assignReviewer(
            @PathVariable Long id,
            @Valid @RequestBody AssignReviewerRequest request,
            @AuthenticationPrincipal AuthPrincipal actor) {
        return ResponseEntity.ok(ApiResponse.ok("Reviewer updated successfully",
                taskService.assignReviewer(id, request.reviewerId(), actor)));
    }

    @PatchMapping("/{id}/status")
    @PreAuthorize("@perm.has('TASK_UPDATE_STATUS')")
    public ResponseEntity<ApiResponse<TaskResponse>> updateStatus(
            @PathVariable Long id,
            @Valid @RequestBody UpdateTaskStatusRequest request,
            @AuthenticationPrincipal AuthPrincipal actor) {
        return ResponseEntity.ok(ApiResponse.ok("Task status updated", taskService.updateStatus(id, request, actor)));
    }

    @PostMapping("/{id}/approve")
    @PreAuthorize("@perm.has('TASK_APPROVE')")
    public ResponseEntity<ApiResponse<TaskResponse>> approveTask(
            @PathVariable Long id,
            @AuthenticationPrincipal AuthPrincipal actor) {
        return ResponseEntity.ok(ApiResponse.ok("Task approved and completed", taskService.approveTask(id, actor)));
    }

    @PostMapping("/{id}/reject")
    @PreAuthorize("@perm.has('TASK_REJECT')")
    public ResponseEntity<ApiResponse<TaskResponse>> rejectTask(
            @PathVariable Long id,
            @Valid @RequestBody RejectTaskRequest request,
            @AuthenticationPrincipal AuthPrincipal actor) {
        return ResponseEntity.ok(ApiResponse.ok("Task rejected and returned to IN_PROGRESS",
                taskService.rejectTask(id, request, actor)));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("@perm.has('TASK_DELETE')")
    public ResponseEntity<ApiResponse<Void>> deleteTask(
            @PathVariable Long id,
            @AuthenticationPrincipal AuthPrincipal actor) {
        taskService.deleteTask(id, actor);
        return ResponseEntity.ok(ApiResponse.ok("Task deleted successfully", null));
    }

    @GetMapping("/{id}/comments")
    @PreAuthorize("@perm.has('TASK_VIEW')")
    public ResponseEntity<ApiResponse<List<TaskCommentResponse>>> getComments(
            @PathVariable Long id,
            @AuthenticationPrincipal AuthPrincipal actor) {
        return ResponseEntity.ok(ApiResponse.ok(taskService.getComments(id, actor)));
    }

    @PostMapping("/{id}/comments")
    @PreAuthorize("@perm.has('TASK_COMMENT')")
    public ResponseEntity<ApiResponse<TaskCommentResponse>> addComment(
            @PathVariable Long id,
            @Valid @RequestBody CreateCommentRequest request,
            @AuthenticationPrincipal AuthPrincipal actor) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok("Comment added", taskService.addComment(id, request, actor)));
    }

    @GetMapping("/{id}/activity")
    @PreAuthorize("@perm.has('TASK_VIEW')")
    public ResponseEntity<ApiResponse<List<TaskActivityResponse>>> getActivity(
            @PathVariable Long id,
            @AuthenticationPrincipal AuthPrincipal actor) {
        return ResponseEntity.ok(ApiResponse.ok(taskService.getActivity(id, actor)));
    }

    @GetMapping("/projects/{projectId}/progress")
    @PreAuthorize("@perm.has('TASK_VIEW')")
    public ResponseEntity<ApiResponse<ProjectProgressResponse>> getProjectProgress(
            @PathVariable Long projectId,
            @AuthenticationPrincipal AuthPrincipal actor) {
        return ResponseEntity.ok(ApiResponse.ok(analyticsService.getProjectProgress(projectId, actor)));
    }

    @PostMapping("/projects/{projectId}/resync-summary")
    @PreAuthorize("@perm.has('ACCESS_MANAGE')")
    public ResponseEntity<ApiResponse<Void>> resyncProjectSummary(@PathVariable Long projectId) {
        taskService.syncProjectSummarySafe(projectId);
        return ResponseEntity.ok(ApiResponse.ok("Project summary resync triggered", null));
    }

    @PostMapping("/overdue/run-now")
    @PreAuthorize("@perm.has('ACCESS_MANAGE')")
    public ResponseEntity<ApiResponse<Map<String, Integer>>> runOverdueCheckNow() {
        int notified = overdueTaskScheduler.detectAndNotifyOverdueTasks();
        return ResponseEntity.ok(ApiResponse.ok("Overdue detection completed", Map.of("newlyNotified", notified)));
    }

    @GetMapping("/{id}/subtasks")
    @PreAuthorize("@perm.has('TASK_VIEW')")
    public ResponseEntity<ApiResponse<List<TaskResponse>>> getSubtasks(
            @PathVariable Long id,
            @AuthenticationPrincipal AuthPrincipal actor) {
        return ResponseEntity.ok(ApiResponse.ok(taskService.getSubtasks(id, actor)));
    }
}
