package com.taskflow.task.service;

import com.taskflow.task.client.AuthServiceClient;
import com.taskflow.task.client.ProjectServiceClient;
import com.taskflow.task.dto.*;
import com.taskflow.task.entity.*;
import com.taskflow.task.exception.ApiException;
import com.taskflow.task.repository.TaskActivityLogRepository;
import com.taskflow.task.repository.TaskCommentRepository;
import com.taskflow.task.repository.TaskRepository;
import com.taskflow.task.repository.TaskSpecifications;
import com.taskflow.task.security.AuthPrincipal;
import feign.FeignException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDate;
import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
public class TaskService {

    private static final Logger log = LoggerFactory.getLogger(TaskService.class);
    private static final Set<String> ALLOWED_SORTS = Set.of("id", "taskKey", "title", "priority", "status", "startDate", "dueDate", "createdAt", "updatedAt");

    private final TaskRepository taskRepository;
    private final TaskCommentRepository commentRepository;
    private final TaskActivityLogRepository activityRepository;
    private final ProjectServiceClient projectServiceClient;
    private final AuthServiceClient authServiceClient;

    public TaskService(TaskRepository taskRepository,
                       TaskCommentRepository commentRepository,
                       TaskActivityLogRepository activityRepository,
                       ProjectServiceClient projectServiceClient,
                       AuthServiceClient authServiceClient) {
        this.taskRepository = taskRepository;
        this.commentRepository = commentRepository;
        this.activityRepository = activityRepository;
        this.projectServiceClient = projectServiceClient;
        this.authServiceClient = authServiceClient;
    }

    @Transactional
    public TaskResponse createTask(CreateTaskRequest request, AuthPrincipal actor) {
        validateDates(request.startDate(), request.dueDate());

        ProjectAccessCheckDto project = fetchProjectAccessOrThrow(request.projectId());
        requireManageProject(project, actor);

        if ("CANCELLED".equals(project.status()) || "COMPLETED".equals(project.status())) {
            throw new ApiException(HttpStatus.CONFLICT, "PROJECT_CLOSED", "Cannot add tasks to a " + project.status() + " project");
        }
        if (!project.isMember(request.assigneeId())) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "ASSIGNEE_NOT_PROJECT_MEMBER",
                    "Tasks can only be assigned to members of the project");
        }

        UserSummaryDto assignee = fetchUserOrThrow(request.assigneeId());
        if (!assignee.active()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INACTIVE_ASSIGNEE", "Cannot assign task to a deactivated user");
        }

        Task task = new Task();
        task.setTaskKey(generateTempKey());
        task.setProjectId(project.projectId());
        task.setTitle(request.title().trim());
        task.setDescription(trimToNull(request.description()));
        task.setAssigneeId(assignee.id());
        task.setCreatedBy(actor.userId());
        task.setUpdatedBy(actor.userId());
        task.setPriority(request.priority());
        task.setStatus(TaskStatus.TODO);
        task.setStartDate(request.startDate());
        task.setDueDate(request.dueDate());
        task.setOverdue(request.dueDate().isBefore(LocalDate.now()));
        if (task.isOverdue()) {
            task.setOverdueDetectedAt(Instant.now());
        }

        Task saved = taskRepository.save(task);
        saved.setTaskKey(project.projectCode() + "-" + saved.getId());
        saved = taskRepository.save(saved);

        logActivity(saved, "TASK_CREATED", null, null, saved.getTitle(),
                "Assigned to " + assignee.fullName() + " | Priority: " + saved.getPriority() + " | Due: " + saved.getDueDate(),
                actor.userId());

        syncProjectSummarySafe(project.projectId());

        Map<Long, UserSummaryDto> users = Map.of(
                assignee.id(), assignee,
                actor.userId(), new UserSummaryDto(actor.userId(), actor.fullName(), actor.email(), actor.role(), null, true)
        );
        return toResponse(saved, project.projectName(), users);
    }

    @Transactional(readOnly = true)
    public PageResponse<TaskResponse> listTasks(Long projectId, Long assigneeId, TaskStatus status, TaskPriority priority,
                                                LocalDate dueFrom, LocalDate dueTo, Boolean overdueOnly, String search,
                                                int page, int size, String sortBy, String sortDir, AuthPrincipal actor) {
        String safeSort = ALLOWED_SORTS.contains(sortBy) ? sortBy : "updatedAt";
        Sort.Direction dir = "asc".equalsIgnoreCase(sortDir) ? Sort.Direction.ASC : Sort.Direction.DESC;
        Pageable pageable = PageRequest.of(Math.max(0, page), Math.min(Math.max(1, size), 100), Sort.by(dir, safeSort));

        Collection<Long> allowedProjects = null;
        Long effectiveAssignee = assigneeId;
        if (actor.isEmployee()) {
            allowedProjects = projectServiceClient.getAccessibleProjectIds(actor.userId(), actor.role());
            effectiveAssignee = actor.userId();
        } else if (actor.isProjectManager()) {
            allowedProjects = projectServiceClient.getAccessibleProjectIds(actor.userId(), actor.role());
        }

        if (projectId != null && allowedProjects != null && !allowedProjects.contains(projectId)) {
            throw new ApiException(HttpStatus.FORBIDDEN, "PROJECT_ACCESS_DENIED", "You do not have access to this project");
        }

        Specification<Task> spec = TaskSpecifications.filterTasks(
                allowedProjects, projectId, effectiveAssignee, status, priority, dueFrom, dueTo, overdueOnly, search
        );
        Page<Task> taskPage = taskRepository.findAll(spec, pageable);
        return PageResponse.from(enrichTasksPage(taskPage));
    }

    @Transactional(readOnly = true)
    public PageResponse<TaskResponse> getMyTasks(TaskStatus status, TaskPriority priority, Boolean overdueOnly,
                                                 String search, int page, int size, String sortBy, String sortDir,
                                                 AuthPrincipal actor) {
        String safeSort = ALLOWED_SORTS.contains(sortBy) ? sortBy : "dueDate";
        Sort.Direction dir = "desc".equalsIgnoreCase(sortDir) ? Sort.Direction.DESC : Sort.Direction.ASC;
        Pageable pageable = PageRequest.of(Math.max(0, page), Math.min(Math.max(1, size), 100), Sort.by(dir, safeSort));

        Specification<Task> spec = TaskSpecifications.filterTasks(
                null, null, actor.userId(), status, priority, null, null, overdueOnly, search
        );
        return PageResponse.from(enrichTasksPage(taskRepository.findAll(spec, pageable)));
    }

    @Transactional(readOnly = true)
    public TaskResponse getTaskById(Long taskId, AuthPrincipal actor) {
        Task task = findOrThrow(taskId);
        ProjectAccessCheckDto project = fetchProjectAccessOrThrow(task.getProjectId());
        requireTaskReadAccess(task, project, actor);

        Map<Long, UserSummaryDto> users = fetchUsersSafe(Set.of(task.getAssigneeId(), task.getCreatedBy()));
        return toResponse(task, project.projectName(), users);
    }

    @Transactional
    public TaskResponse updateTask(Long taskId, UpdateTaskRequest request, AuthPrincipal actor) {
        Task task = findOrThrow(taskId);
        ProjectAccessCheckDto project = fetchProjectAccessOrThrow(task.getProjectId());
        requireManageProject(project, actor);
        validateDates(request.startDate(), request.dueDate());

        String newTitle = request.title().trim();
        if (!task.getTitle().equals(newTitle)) {
            logActivity(task, "TITLE_UPDATED", "title", task.getTitle(), newTitle, null, actor.userId());
            task.setTitle(newTitle);
        }
        task.setDescription(trimToNull(request.description()));

        if (task.getPriority() != request.priority()) {
            logActivity(task, "PRIORITY_CHANGED", "priority", task.getPriority().name(), request.priority().name(), null, actor.userId());
            task.setPriority(request.priority());
        }
        if (!task.getStartDate().equals(request.startDate())) {
            logActivity(task, "START_DATE_CHANGED", "startDate", task.getStartDate().toString(), request.startDate().toString(), null, actor.userId());
            task.setStartDate(request.startDate());
        }
        if (!task.getDueDate().equals(request.dueDate())) {
            logActivity(task, "DEADLINE_CHANGED", "dueDate", task.getDueDate().toString(), request.dueDate().toString(), null, actor.userId());
            task.setDueDate(request.dueDate());
            if (!task.getDueDate().isBefore(LocalDate.now())) {
                task.setOverdue(false);
                task.setOverdueDetectedAt(null);
            }
        }
        task.setUpdatedBy(actor.userId());

        Task saved = taskRepository.save(task);
        Map<Long, UserSummaryDto> users = fetchUsersSafe(Set.of(saved.getAssigneeId(), saved.getCreatedBy()));
        return toResponse(saved, project.projectName(), users);
    }

    @Transactional
    public TaskResponse reassignTask(Long taskId, Long newAssigneeId, AuthPrincipal actor) {
        Task task = findOrThrow(taskId);
        ProjectAccessCheckDto project = fetchProjectAccessOrThrow(task.getProjectId());
        requireManageProject(project, actor);

        if (!project.isMember(newAssigneeId)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "ASSIGNEE_NOT_PROJECT_MEMBER",
                    "New assignee must be a member of the project");
        }
        UserSummaryDto newAssignee = fetchUserOrThrow(newAssigneeId);
        if (!newAssignee.active()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INACTIVE_ASSIGNEE", "Cannot assign task to a deactivated user");
        }

        Long oldAssigneeId = task.getAssigneeId();
        if (!oldAssigneeId.equals(newAssigneeId)) {
            task.setAssigneeId(newAssigneeId);
            task.setUpdatedBy(actor.userId());
            task = taskRepository.save(task);
            logActivity(task, "TASK_REASSIGNED", "assigneeId", String.valueOf(oldAssigneeId),
                    newAssignee.fullName() + " (#" + newAssigneeId + ")", null, actor.userId());
        }

        Map<Long, UserSummaryDto> users = fetchUsersSafe(Set.of(task.getAssigneeId(), task.getCreatedBy()));
        return toResponse(task, project.projectName(), users);
    }

    @Transactional
    public TaskResponse updateStatus(Long taskId, UpdateTaskStatusRequest request, AuthPrincipal actor) {
        Task task = findOrThrow(taskId);
        ProjectAccessCheckDto project = fetchProjectAccessOrThrow(task.getProjectId());

        boolean isManagerOrAdmin = actor.isAdmin() || project.managerId().equals(actor.userId());
        boolean isAssignee = task.getAssigneeId().equals(actor.userId());

        if (!isManagerOrAdmin && !isAssignee) {
            throw new ApiException(HttpStatus.FORBIDDEN, "TASK_MODIFY_DENIED", "You can only update your assigned tasks");
        }

        TaskStatus current = task.getStatus();
        TaskStatus target = request.status();

        if (target == TaskStatus.COMPLETED) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "USE_APPROVAL_ENDPOINT",
                    "Tasks cannot be marked COMPLETED directly. Submit for review and use the manager approval endpoint.");
        }
        if (current == target) {
            Map<Long, UserSummaryDto> users = fetchUsersSafe(Set.of(task.getAssigneeId(), task.getCreatedBy()));
            return toResponse(task, project.projectName(), users);
        }

        boolean allowed = (current == TaskStatus.TODO && target == TaskStatus.IN_PROGRESS)
                || (current == TaskStatus.IN_PROGRESS && target == TaskStatus.IN_REVIEW);

        if (!allowed) {
            throw new ApiException(HttpStatus.CONFLICT, "INVALID_STATUS_TRANSITION",
                    "Invalid status transition from " + current + " to " + target +
                            ". Allowed workflow: TODO -> IN_PROGRESS -> IN_REVIEW -> COMPLETED.");
        }

        task.setStatus(target);
        if (target == TaskStatus.IN_REVIEW) {
            task.setSubmittedAt(Instant.now());
        }
        task.setUpdatedBy(actor.userId());
        Task saved = taskRepository.save(task);

        String activityType = target == TaskStatus.IN_REVIEW ? "SUBMITTED_FOR_REVIEW" : "STATUS_CHANGED";
        logActivity(saved, activityType, "status", current.name(), target.name(), trimToNull(request.note()), actor.userId());
        syncProjectSummarySafe(project.projectId());

        Map<Long, UserSummaryDto> users = fetchUsersSafe(Set.of(saved.getAssigneeId(), saved.getCreatedBy()));
        return toResponse(saved, project.projectName(), users);
    }

    @Transactional
    public TaskResponse approveTask(Long taskId, AuthPrincipal actor) {
        Task task = findOrThrow(taskId);
        ProjectAccessCheckDto project = fetchProjectAccessOrThrow(task.getProjectId());
        requireManageProject(project, actor);

        if (task.getStatus() != TaskStatus.IN_REVIEW) {
            throw new ApiException(HttpStatus.CONFLICT, "INVALID_STATUS_TRANSITION",
                    "Only tasks in IN_REVIEW status can be approved. Current status: " + task.getStatus());
        }

        task.setStatus(TaskStatus.COMPLETED);
        task.setCompletedAt(Instant.now());
        task.setOverdue(false);
        task.setOverdueDetectedAt(null);
        task.setUpdatedBy(actor.userId());
        Task saved = taskRepository.save(task);

        logActivity(saved, "TASK_APPROVED", "status", TaskStatus.IN_REVIEW.name(), TaskStatus.COMPLETED.name(),
                "Approved and marked completed", actor.userId());
        syncProjectSummarySafe(project.projectId());

        Map<Long, UserSummaryDto> users = fetchUsersSafe(Set.of(saved.getAssigneeId(), saved.getCreatedBy()));
        return toResponse(saved, project.projectName(), users);
    }

    @Transactional
    public TaskResponse rejectTask(Long taskId, RejectTaskRequest request, AuthPrincipal actor) {
        Task task = findOrThrow(taskId);
        ProjectAccessCheckDto project = fetchProjectAccessOrThrow(task.getProjectId());
        requireManageProject(project, actor);

        if (task.getStatus() != TaskStatus.IN_REVIEW) {
            throw new ApiException(HttpStatus.CONFLICT, "INVALID_STATUS_TRANSITION",
                    "Only tasks in IN_REVIEW status can be rejected. Current status: " + task.getStatus());
        }

        String reason = request.reason().trim();
        if (reason.isEmpty()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "REJECTION_REASON_REQUIRED", "Rejection must include a reason");
        }

        task.setStatus(TaskStatus.IN_PROGRESS);
        task.setLastRejectionReason(reason);
        task.setUpdatedBy(actor.userId());
        Task saved = taskRepository.save(task);

        logActivity(saved, "TASK_REJECTED", "status", TaskStatus.IN_REVIEW.name(), TaskStatus.IN_PROGRESS.name(),
                reason, actor.userId());
        syncProjectSummarySafe(project.projectId());

        Map<Long, UserSummaryDto> users = fetchUsersSafe(Set.of(saved.getAssigneeId(), saved.getCreatedBy()));
        return toResponse(saved, project.projectName(), users);
    }

    @Transactional
    public void deleteTask(Long taskId, AuthPrincipal actor) {
        Task task = findOrThrow(taskId);
        ProjectAccessCheckDto project = fetchProjectAccessOrThrow(task.getProjectId());
        requireManageProject(project, actor);

        Long projectId = task.getProjectId();
        taskRepository.delete(task);
        syncProjectSummarySafe(projectId);
    }

    @Transactional(readOnly = true)
    public List<TaskCommentResponse> getComments(Long taskId, AuthPrincipal actor) {
        Task task = findOrThrow(taskId);
        ProjectAccessCheckDto project = fetchProjectAccessOrThrow(task.getProjectId());
        requireTaskReadAccess(task, project, actor);

        List<TaskComment> comments = commentRepository.findByTaskIdOrderByCreatedAtAsc(taskId);
        Set<Long> authorIds = comments.stream().map(TaskComment::getAuthorId).collect(Collectors.toSet());
        Map<Long, UserSummaryDto> users = fetchUsersSafe(authorIds);
        return comments.stream().map(c -> {
            UserSummaryDto u = users.get(c.getAuthorId());
            return new TaskCommentResponse(
                    c.getId(), taskId, c.getAuthorId(),
                    u != null ? u.fullName() : "User #" + c.getAuthorId(),
                    u != null ? u.role() : "UNKNOWN",
                    c.getContent(), c.getCreatedAt(), c.getUpdatedAt()
            );
        }).toList();
    }

    @Transactional
    public TaskCommentResponse addComment(Long taskId, CreateCommentRequest request, AuthPrincipal actor) {
        Task task = findOrThrow(taskId);
        ProjectAccessCheckDto project = fetchProjectAccessOrThrow(task.getProjectId());
        requireTaskReadAccess(task, project, actor);

        String content = request.content().trim();
        if (content.isEmpty()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "EMPTY_COMMENT", "Comment content cannot be empty");
        }

        TaskComment comment = new TaskComment();
        comment.setTask(task);
        comment.setAuthorId(actor.userId());
        comment.setContent(content);
        TaskComment saved = commentRepository.save(comment);

        logActivity(task, "COMMENT_ADDED", null, null, null,
                content.length() > 140 ? content.substring(0, 140) + "..." : content,
                actor.userId());

        return new TaskCommentResponse(
                saved.getId(), taskId, actor.userId(),
                actor.fullName(), actor.role(), saved.getContent(),
                saved.getCreatedAt(), saved.getUpdatedAt()
        );
    }

    @Transactional(readOnly = true)
    public List<TaskActivityResponse> getActivity(Long taskId, AuthPrincipal actor) {
        Task task = findOrThrow(taskId);
        ProjectAccessCheckDto project = fetchProjectAccessOrThrow(task.getProjectId());
        requireTaskReadAccess(task, project, actor);

        List<TaskActivityLog> logs = activityRepository.findByTaskIdOrderByCreatedAtDesc(taskId);
        Set<Long> actorIds = logs.stream().map(TaskActivityLog::getPerformedBy).collect(Collectors.toSet());
        Map<Long, UserSummaryDto> users = fetchUsersSafe(actorIds);
        return logs.stream().map(l -> {
            UserSummaryDto u = users.get(l.getPerformedBy());
            return new TaskActivityResponse(
                    l.getId(), taskId, l.getActivityType(), l.getFieldName(),
                    l.getOldValue(), l.getNewValue(), l.getComment(),
                    l.getPerformedBy(),
                    u != null ? u.fullName() : (l.getPerformedBy() == 0L ? "System Scheduler" : "User #" + l.getPerformedBy()),
                    l.getCreatedAt()
            );
        }).toList();
    }

    @Transactional(readOnly = true)
    public void syncProjectSummarySafe(Long projectId) {
        try {
            long total = taskRepository.countByProjectId(projectId);
            long completed = taskRepository.countByProjectIdAndStatus(projectId, TaskStatus.COMPLETED);
            long active = total - completed;
            projectServiceClient.syncTaskSummary(projectId, new TaskSummarySyncRequest((int) total, (int) active, (int) completed));
        } catch (Exception ex) {
            log.warn("One-way task summary sync failed for project {}: {}", projectId, ex.getMessage());
        }
    }

    private void validateDates(LocalDate startDate, LocalDate dueDate) {
        if (dueDate.isBefore(startDate)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_TASK_DATES", "Due date cannot be earlier than start date");
        }
    }

    private void requireManageProject(ProjectAccessCheckDto project, AuthPrincipal actor) {
        if (actor.isAdmin() || project.managerId().equals(actor.userId())) {
            return;
        }
        throw new ApiException(HttpStatus.FORBIDDEN, "PROJECT_MANAGE_DENIED",
                "Only the assigned Project Manager or Admin can perform this action");
    }

    private void requireTaskReadAccess(Task task, ProjectAccessCheckDto project, AuthPrincipal actor) {
        if (actor.isAdmin() || project.managerId().equals(actor.userId())) {
            return;
        }
        if (task.getAssigneeId().equals(actor.userId())) {
            return;
        }
        throw new ApiException(HttpStatus.FORBIDDEN, "TASK_ACCESS_DENIED", "You do not have access to this task");
    }

    private ProjectAccessCheckDto fetchProjectAccessOrThrow(Long projectId) {
        try {
            return projectServiceClient.getProjectAccessCheck(projectId);
        } catch (FeignException.NotFound ex) {
            throw new ApiException(HttpStatus.NOT_FOUND, "PROJECT_NOT_FOUND", "Project not found with id: " + projectId);
        }
    }

    private UserSummaryDto fetchUserOrThrow(Long userId) {
        try {
            return authServiceClient.getUserSummary(userId);
        } catch (FeignException.NotFound ex) {
            throw new ApiException(HttpStatus.NOT_FOUND, "USER_NOT_FOUND", "User not found with id: " + userId);
        }
    }

    private Map<Long, UserSummaryDto> fetchUsersSafe(Set<Long> userIds) {
        Set<Long> validIds = userIds.stream().filter(id -> id != null && id > 0).collect(Collectors.toSet());
        if (validIds.isEmpty()) {
            return Map.of();
        }
        try {
            return authServiceClient.getUsersBatch(new BatchUserLookupRequest(new ArrayList<>(validIds))).stream()
                    .collect(Collectors.toMap(UserSummaryDto::id, Function.identity(), (a, b) -> a));
        } catch (Exception ex) {
            log.warn("Could not enrich users from Auth Service: {}", ex.getMessage());
            return Map.of();
        }
    }

    private Page<TaskResponse> enrichTasksPage(Page<Task> taskPage) {
        Set<Long> userIds = new HashSet<>();
        Set<Long> projectIds = new HashSet<>();
        for (Task t : taskPage.getContent()) {
            userIds.add(t.getAssigneeId());
            userIds.add(t.getCreatedBy());
            projectIds.add(t.getProjectId());
        }
        Map<Long, UserSummaryDto> users = fetchUsersSafe(userIds);
        Map<Long, String> projectNames = new HashMap<>();
        for (Long pid : projectIds) {
            try {
                projectNames.put(pid, projectServiceClient.getProjectAccessCheck(pid).projectName());
            } catch (Exception ex) {
                projectNames.put(pid, "Project #" + pid);
            }
        }
        return taskPage.map(t -> toResponse(t, projectNames.get(t.getProjectId()), users));
    }

    private void logActivity(Task task, String type, String field, String oldVal, String newVal, String comment, Long actorId) {
        TaskActivityLog logEntry = new TaskActivityLog();
        logEntry.setTask(task);
        logEntry.setActivityType(type);
        logEntry.setFieldName(field);
        logEntry.setOldValue(oldVal);
        logEntry.setNewValue(newVal);
        logEntry.setComment(comment);
        logEntry.setPerformedBy(actorId);
        activityRepository.save(logEntry);
    }

    private Task findOrThrow(Long id) {
        return taskRepository.findById(id)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "TASK_NOT_FOUND", "Task not found with id: " + id));
    }

    private TaskResponse toResponse(Task t, String projectName, Map<Long, UserSummaryDto> users) {
        UserSummaryDto assignee = users.get(t.getAssigneeId());
        UserSummaryDto creator = users.get(t.getCreatedBy());
        return new TaskResponse(
                t.getId(),
                t.getTaskKey(),
                t.getProjectId(),
                projectName != null ? projectName : "Project #" + t.getProjectId(),
                t.getTitle(),
                t.getDescription(),
                t.getAssigneeId(),
                assignee != null ? assignee.fullName() : "User #" + t.getAssigneeId(),
                assignee != null ? assignee.email() : null,
                t.getCreatedBy(),
                creator != null ? creator.fullName() : "User #" + t.getCreatedBy(),
                t.getUpdatedBy(),
                t.getPriority(),
                t.getStatus(),
                t.getStartDate(),
                t.getDueDate(),
                t.getSubmittedAt(),
                t.getCompletedAt(),
                t.getLastRejectionReason(),
                t.isOverdueNow() || t.isOverdue(),
                t.getOverdueDetectedAt(),
                t.getCreatedAt(),
                t.getUpdatedAt()
        );
    }

    private String generateTempKey() {
        return "TMP-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();
    }

    private String trimToNull(String value) {
        if (value == null) return null;
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }
}
