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
    private static final Set<String> ALLOWED_SORTS = Set.of("id", "taskKey", "title", "priority", "status", "startDate",
            "dueDate", "createdAt", "updatedAt");

    private final TaskRepository taskRepository;
    private final TaskCommentRepository commentRepository;
    private final TaskActivityLogRepository activityRepository;
    private final ProjectServiceClient projectServiceClient;
    private final AuthServiceClient authServiceClient;
    private final NotificationService notificationService;

    public TaskService(TaskRepository taskRepository,
            TaskCommentRepository commentRepository,
            TaskActivityLogRepository activityRepository,
            ProjectServiceClient projectServiceClient,
            AuthServiceClient authServiceClient,
            NotificationService notificationService) {
        this.taskRepository = taskRepository;
        this.commentRepository = commentRepository;
        this.activityRepository = activityRepository;
        this.projectServiceClient = projectServiceClient;
        this.authServiceClient = authServiceClient;
        this.notificationService = notificationService;
    }

    @Transactional
    public TaskResponse createTask(CreateTaskRequest request, AuthPrincipal actor) {
        validateDates(request.startDate(), request.dueDate());

        ProjectAccessCheckDto project = fetchProjectAccessOrThrow(request.projectId());
        requireManageProject(project, actor, "TASK_CREATE");

        if ("CANCELLED".equals(project.status()) || "COMPLETED".equals(project.status())) {
            throw new ApiException(HttpStatus.CONFLICT, "PROJECT_CLOSED",
                    "Cannot add tasks to a " + project.status() + " project");
        }

        // Optional parent task (1-level hierarchy: Parent Task -> Subtask, same
        // project)
        if (request.parentTaskId() != null) {
            Task parent = findOrThrow(request.parentTaskId());
            if (!parent.getProjectId().equals(project.projectId())) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_PARENT_TASK",
                        "Subtask must belong to the same project as its parent task.");
            }
            if (parent.getParentTaskId() != null) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "NESTED_SUBTASK_NOT_ALLOWED",
                        "Subtasks cannot have nested sub-subtasks (keep 1 level: Task -> Subtask).");
            }
        }

        // Optional assignee (null = Unassigned pool so project members can Pick/Claim
        // it)
        UserSummaryDto assignee = null;
        if (request.assigneeId() != null) {
            if (!project.isMember(request.assigneeId())) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "ASSIGNEE_NOT_PROJECT_MEMBER",
                        "Tasks can only be assigned to members of the project");
            }
            assignee = fetchUserOrThrow(request.assigneeId());
            if (!assignee.active()) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "INACTIVE_ASSIGNEE",
                        "Cannot assign task to a deactivated user");
            }
        }

        // Explicit reviewer (defaults to creator / Project Manager)
        Long reviewerId = request.reviewerId() != null ? request.reviewerId() : actor.userId();
        UserSummaryDto reviewer = fetchUserOrThrow(reviewerId);
        if (!reviewer.active()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INACTIVE_REVIEWER",
                    "Selected reviewer account is deactivated");
        }
        if (assignee != null && assignee.id().equals(reviewer.id())) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "SELF_REVIEW_NOT_ALLOWED",
                    "Assignee and Reviewer must be different people (Separation of Duties).");
        }

        Task task = new Task();
        task.setTaskKey(generateTempKey());
        task.setProjectId(project.projectId());
        task.setParentTaskId(request.parentTaskId());
        task.setTitle(request.title().trim());
        task.setDescription(trimToNull(request.description()));
        task.setAssigneeId(assignee != null ? assignee.id() : null);
        task.setReviewerId(reviewer.id());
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

        String assignedLabel = assignee != null ? assignee.fullName() : "Unassigned (Pool)";
        logActivity(saved, "TASK_CREATED", null, null, saved.getTitle(),
                "Assignee: " + assignedLabel + " | Reviewer: " + reviewer.fullName()
                        + " | Priority: " + saved.getPriority() + " | Due: " + saved.getDueDate(),
                actor.userId());

        syncProjectSummarySafe(project.projectId());
        if (assignee != null && !assignee.id().equals(actor.userId())) {
            notificationService.notifySafe(
                    assignee.id(), saved.getId(), "TASK_ASSIGNED",
                    "New task assigned: " + saved.getTaskKey(),
                    actor.fullName() + " assigned \"" + saved.getTitle() + "\" to you.");
        }

        Map<Long, UserSummaryDto> users = new HashMap<>();
        if (assignee != null) {
            users.put(assignee.id(), assignee);
        }
        users.put(reviewer.id(), reviewer);
        users.put(actor.userId(),
                new UserSummaryDto(actor.userId(), actor.fullName(), actor.email(), actor.role(), null, true));
        return toResponse(saved, project.projectName(), users);
    }

    @Transactional(readOnly = true)
    public PageResponse<TaskResponse> listTasks(Long projectId, Long assigneeId, TaskStatus status,
            TaskPriority priority,
            LocalDate dueFrom, LocalDate dueTo, Boolean overdueOnly, String search,
            int page, int size, String sortBy, String sortDir, AuthPrincipal actor) {
        String safeSort = ALLOWED_SORTS.contains(sortBy) ? sortBy : "updatedAt";
        Sort.Direction dir = "asc".equalsIgnoreCase(sortDir) ? Sort.Direction.ASC : Sort.Direction.DESC;
        Pageable pageable = PageRequest.of(Math.max(0, page), Math.min(Math.max(1, size), 100), Sort.by(dir, safeSort));

        Collection<Long> allowedProjects = null;
        Long effectiveAssignee = assigneeId;
        Long visibleToUserId = null;
        if (actor.isEmployee() && !actor.isTester()) {
            allowedProjects = projectServiceClient.getAccessibleProjectIds(actor.userId(), actor.role());
            if (assigneeId == null) {
                visibleToUserId = actor.userId();
            } else if (!assigneeId.equals(actor.userId())) {
                effectiveAssignee = actor.userId();
            }
        } else if (actor.isProjectManager() || actor.isTester()) {
            allowedProjects = projectServiceClient.getAccessibleProjectIds(actor.userId(), actor.role());
        }

        if (projectId != null && allowedProjects != null && !allowedProjects.contains(projectId)) {
            throw new ApiException(HttpStatus.FORBIDDEN, "PROJECT_ACCESS_DENIED",
                    "You do not have access to this project");
        }

        Specification<Task> spec = TaskSpecifications.filterTasks(
                allowedProjects, projectId, effectiveAssignee, visibleToUserId, status, priority, dueFrom, dueTo,
                overdueOnly, search);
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
                null, null, actor.userId(), null, status, priority, null, null, overdueOnly, search);
        return PageResponse.from(enrichTasksPage(taskRepository.findAll(spec, pageable)));
    }

    @Transactional(readOnly = true)
    public TaskResponse getTaskById(Long taskId, AuthPrincipal actor) {
        Task task = findOrThrow(taskId);
        ProjectAccessCheckDto project = fetchProjectAccessOrThrow(task.getProjectId());
        requireTaskReadAccess(task, project, actor);

        Map<Long, UserSummaryDto> users = fetchUsersSafe(taskUserIds(task));
        return toResponse(task, project.projectName(), users);
    }

    @Transactional(readOnly = true)
    public List<TaskResponse> getSubtasks(Long parentTaskId, AuthPrincipal actor) {
        Task parent = findOrThrow(parentTaskId);
        ProjectAccessCheckDto project = fetchProjectAccessOrThrow(parent.getProjectId());
        requireTaskReadAccess(parent, project, actor);

        List<Task> subtasks = taskRepository.findByParentTaskIdOrderByIdAsc(parentTaskId);
        if (subtasks.isEmpty()) {
            return List.of();
        }
        Set<Long> userIds = new HashSet<>();
        for (Task s : subtasks) {
            userIds.addAll(taskUserIds(s));
        }
        Map<Long, UserSummaryDto> users = fetchUsersSafe(userIds);
        return subtasks.stream()
                .map(s -> toResponse(s, project.projectName(), users))
                .toList();
    }

    @Transactional
    public TaskResponse updateTask(Long taskId, UpdateTaskRequest request, AuthPrincipal actor) {
        Task task = findOrThrow(taskId);
        ProjectAccessCheckDto project = fetchProjectAccessOrThrow(task.getProjectId());
        requireManageProject(project, actor, "TASK_EDIT");
        validateDates(request.startDate(), request.dueDate());

        String newTitle = request.title().trim();
        if (!task.getTitle().equals(newTitle)) {
            logActivity(task, "TITLE_UPDATED", "title", task.getTitle(), newTitle, null, actor.userId());
            task.setTitle(newTitle);
        }
        task.setDescription(trimToNull(request.description()));

        if (task.getPriority() != request.priority()) {
            logActivity(task, "PRIORITY_CHANGED", "priority", task.getPriority().name(), request.priority().name(),
                    null, actor.userId());
            task.setPriority(request.priority());
        }
        if (!task.getStartDate().equals(request.startDate())) {
            logActivity(task, "START_DATE_CHANGED", "startDate", task.getStartDate().toString(),
                    request.startDate().toString(), null, actor.userId());
            task.setStartDate(request.startDate());
        }
        if (!task.getDueDate().equals(request.dueDate())) {
            logActivity(task, "DEADLINE_CHANGED", "dueDate", task.getDueDate().toString(), request.dueDate().toString(),
                    null, actor.userId());
            task.setDueDate(request.dueDate());
            if (!task.getDueDate().isBefore(LocalDate.now())) {
                task.setOverdue(false);
                task.setOverdueDetectedAt(null);
            }
        }
        task.setUpdatedBy(actor.userId());

        Task saved = taskRepository.save(task);
        Map<Long, UserSummaryDto> users = fetchUsersSafe(taskUserIds(saved));
        return toResponse(saved, project.projectName(), users);
    }

    @Transactional
    public TaskResponse reassignTask(Long taskId, Long newAssigneeId, AuthPrincipal actor) {
        Task task = findOrThrow(taskId);
        ProjectAccessCheckDto project = fetchProjectAccessOrThrow(task.getProjectId());
        requireManageProject(project, actor, "TASK_EDIT");

        if (newAssigneeId != null) {
            if (!project.isMember(newAssigneeId)) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "ASSIGNEE_NOT_PROJECT_MEMBER",
                        "New assignee must be a member of the project");
            }
            if (task.getReviewerId() != null && task.getReviewerId().equals(newAssigneeId)) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "SELF_REVIEW_NOT_ALLOWED",
                        "Assignee and Reviewer must be different people.");
            }
        }

        String newLabel = "Unassigned (Pool)";
        if (newAssigneeId != null) {
            UserSummaryDto newAssignee = fetchUserOrThrow(newAssigneeId);
            if (!newAssignee.active()) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "INACTIVE_ASSIGNEE",
                        "Cannot assign task to a deactivated user");
            }
            newLabel = newAssignee.fullName() + " (#" + newAssigneeId + ")";
        }

        Long oldAssigneeId = task.getAssigneeId();
        if (!Objects.equals(oldAssigneeId, newAssigneeId)) {
            task.setAssigneeId(newAssigneeId);
            task.setUpdatedBy(actor.userId());
            task = taskRepository.save(task);
            logActivity(task, "TASK_REASSIGNED", "assigneeId",
                    oldAssigneeId != null ? String.valueOf(oldAssigneeId) : "UNASSIGNED",
                    newLabel, null, actor.userId());
        }

        Map<Long, UserSummaryDto> users = fetchUsersSafe(taskUserIds(task));
        return toResponse(task, project.projectName(), users);
    }

    @Transactional
    public TaskResponse claimTask(Long taskId, AuthPrincipal actor) {
        Task task = findOrThrow(taskId);
        ProjectAccessCheckDto project = fetchProjectAccessOrThrow(task.getProjectId());

        if (!actor.isAdmin() && !project.managerId().equals(actor.userId()) && !project.isMember(actor.userId())) {
            throw new ApiException(HttpStatus.FORBIDDEN, "NOT_PROJECT_MEMBER",
                    "Only members of this project can pick this task.");
        }
        if (task.getAssigneeId() != null) {
            throw new ApiException(HttpStatus.CONFLICT, "TASK_ALREADY_CLAIMED",
                    "This task is already assigned to another user.");
        }
        if (task.getStatus() != TaskStatus.TODO) {
            throw new ApiException(HttpStatus.CONFLICT, "TASK_NOT_CLAIMABLE",
                    "Only unassigned tasks in TODO status can be picked.");
        }
        if (task.getReviewerId() != null && task.getReviewerId().equals(actor.userId())) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "SELF_REVIEW_NOT_ALLOWED",
                    "You are the Reviewer for this task, so you cannot pick it yourself.");
        }

        task.setAssigneeId(actor.userId());
        task.setStatus(TaskStatus.IN_PROGRESS);
        task.setUpdatedBy(actor.userId());
        Task saved = taskRepository.save(task);

        logActivity(saved, "TASK_CLAIMED", "assigneeId", "UNASSIGNED",
                actor.fullName() + " (#" + actor.userId() + ")",
                "Task picked from Unassigned pool and moved to IN_PROGRESS", actor.userId());
        syncProjectSummarySafe(project.projectId());

        Map<Long, UserSummaryDto> users = fetchUsersSafe(taskUserIds(saved));
        return toResponse(saved, project.projectName(), users);
    }

    @Transactional
    public TaskResponse assignReviewer(Long taskId, Long newReviewerId, AuthPrincipal actor) {
        Task task = findOrThrow(taskId);
        ProjectAccessCheckDto project = fetchProjectAccessOrThrow(task.getProjectId());

        if (!actor.isAdmin() && !actor.hasPermission("TASK_EDIT") && !actor.hasPermission("TASK_APPROVE")
                && !project.managerId().equals(actor.userId())) {
            throw new ApiException(HttpStatus.FORBIDDEN, "REVIEWER_ASSIGN_DENIED",
                    "You do not have permission to change the reviewer.");
        }
        if (task.getAssigneeId() != null && task.getAssigneeId().equals(newReviewerId)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "SELF_REVIEW_NOT_ALLOWED",
                    "Reviewer cannot be the same person as the Assignee.");
        }
        UserSummaryDto reviewer = fetchUserOrThrow(newReviewerId);
        if (!reviewer.active()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INACTIVE_REVIEWER",
                    "Selected reviewer account is deactivated");
        }

        Long oldReviewerId = task.getReviewerId();
        if (!Objects.equals(oldReviewerId, newReviewerId)) {
            task.setReviewerId(newReviewerId);
            task.setUpdatedBy(actor.userId());
            task = taskRepository.save(task);
            logActivity(task, "REVIEWER_CHANGED", "reviewerId",
                    oldReviewerId != null ? String.valueOf(oldReviewerId) : "NONE",
                    reviewer.fullName() + " (#" + newReviewerId + ")", null, actor.userId());
        }

        Map<Long, UserSummaryDto> users = fetchUsersSafe(taskUserIds(task));
        return toResponse(task, project.projectName(), users);
    }

    @Transactional
    public TaskResponse updateStatus(Long taskId, UpdateTaskStatusRequest request, AuthPrincipal actor) {
        Task task = findOrThrow(taskId);
        ProjectAccessCheckDto project = fetchProjectAccessOrThrow(task.getProjectId());

        TaskStatus current = task.getStatus();
        TaskStatus target = request.status();

        if (task.getAssigneeId() == null) {
            throw new ApiException(HttpStatus.CONFLICT, "TASK_UNASSIGNED",
                    "Pick or assign this task to someone before moving its status.");
        }

        boolean isAssignee = task.getAssigneeId().equals(actor.userId());
        boolean isReviewer = task.getReviewerId() != null && task.getReviewerId().equals(actor.userId());
        boolean isAdmin = actor.isAdmin();

        if (target == TaskStatus.COMPLETED) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "USE_APPROVAL_ENDPOINT",
                    "Tasks cannot be marked COMPLETED directly. Submit for review and let the Reviewer approve.");
        }
        if (current == target) {
            Map<Long, UserSummaryDto> users = fetchUsersSafe(taskUserIds(task));
            return toResponse(task, project.projectName(), users);
        }

        boolean forward = (current == TaskStatus.TODO && target == TaskStatus.IN_PROGRESS)
                || (current == TaskStatus.IN_PROGRESS && target == TaskStatus.IN_REVIEW);
        boolean backward = (current == TaskStatus.IN_PROGRESS && target == TaskStatus.TODO)
                || (current == TaskStatus.IN_REVIEW && target == TaskStatus.IN_PROGRESS)
                || (current == TaskStatus.QA_TESTING && target == TaskStatus.IN_PROGRESS);
        boolean reopen = current == TaskStatus.COMPLETED && target == TaskStatus.IN_PROGRESS;

        if (!forward && !backward && !reopen) {
            throw new ApiException(HttpStatus.CONFLICT, "INVALID_STATUS_TRANSITION",
                    "Invalid status transition from " + current + " to " + target +
                            ". Allowed: TODO <-> IN_PROGRESS -> IN_REVIEW (Code Review) -> QA_TESTING -> COMPLETED.");
        }

        if (forward && !isAssignee) {
            throw new ApiException(HttpStatus.FORBIDDEN, "ASSIGNEE_ONLY",
                    "Only the assigned user who picked this task can move it forward or submit it for review.");
        }
        if (forward && isAssignee && !actor.hasPermission("TASK_UPDATE_STATUS")) {
            throw new ApiException(HttpStatus.FORBIDDEN, "PERMISSION_DENIED",
                    "Missing required permission: TASK_UPDATE_STATUS");
        }
        if (current == TaskStatus.IN_PROGRESS && target == TaskStatus.TODO && !isAssignee) {
            throw new ApiException(HttpStatus.FORBIDDEN, "ASSIGNEE_ONLY",
                    "Only the assigned user or Admin can move this task back to TODO.");
        }
        if ((current == TaskStatus.IN_REVIEW || current == TaskStatus.QA_TESTING)
                && target == TaskStatus.IN_PROGRESS
                && !isAssignee && !isReviewer && !actor.hasPermission("TASK_REJECT") && !isAdmin) {
            throw new ApiException(HttpStatus.FORBIDDEN, "REVIEWER_OR_ASSIGNEE_ONLY",
                    "Only the Assignee (Pull Back), assigned Reviewer, QA Tester, TASK_REJECT holder, or Admin can move this task back to IN_PROGRESS.");
        }
        if (reopen && !isReviewer && !actor.hasPermission("TASK_APPROVE") && !isAdmin) {
            throw new ApiException(HttpStatus.FORBIDDEN, "TASK_REOPEN_DENIED",
                    "Only the assigned Reviewer, TASK_APPROVE holder, or Admin can reopen a completed task.");
        }

        task.setStatus(target);
        if (target == TaskStatus.IN_REVIEW) {
            task.setSubmittedAt(Instant.now());
        } else if (backward && (current == TaskStatus.IN_REVIEW || current == TaskStatus.QA_TESTING)) {
            task.setSubmittedAt(null);
        } else if (reopen) {
            task.setCompletedAt(null);
            boolean overdueNow = task.getDueDate().isBefore(LocalDate.now());
            task.setOverdue(overdueNow);
            if (!overdueNow) {
                task.setOverdueDetectedAt(null);
            }
        }
        task.setUpdatedBy(actor.userId());
        Task saved = taskRepository.save(task);

        String activityType;
        if (reopen) {
            activityType = "TASK_REOPENED";
        } else if (backward) {
            activityType = "STATUS_REVERTED";
        } else if (target == TaskStatus.IN_REVIEW) {
            activityType = "SUBMITTED_FOR_REVIEW";
        } else {
            activityType = "STATUS_CHANGED";
        }
        logActivity(saved, activityType, "status", current.name(), target.name(), trimToNull(request.note()),
                actor.userId());
        if (target == TaskStatus.IN_REVIEW && task.getReviewerId() != null
                && !task.getReviewerId().equals(actor.userId())) {
            notificationService.notifySafe(
                    task.getReviewerId(), saved.getId(), "CODE_REVIEW_READY",
                    "Code review requested: " + saved.getTaskKey(),
                    actor.fullName() + " submitted \"" + saved.getTitle() + "\" for Code Review.");
        }
        syncProjectSummarySafe(project.projectId());

        Map<Long, UserSummaryDto> users = fetchUsersSafe(taskUserIds(saved));
        return toResponse(saved, project.projectName(), users);
    }

    @Transactional
    public TaskResponse approveTask(Long taskId, AuthPrincipal actor) {
        Task task = findOrThrow(taskId);
        ProjectAccessCheckDto project = fetchProjectAccessOrThrow(task.getProjectId());

        if (actor.userId().equals(task.getAssigneeId())) {
            throw new ApiException(HttpStatus.FORBIDDEN, "SELF_APPROVAL_FORBIDDEN",
                    "You cannot approve your own task (Separation of Duties).");
        }
        boolean isReviewer = task.getReviewerId() != null && task.getReviewerId().equals(actor.userId());
        if (!isReviewer && !actor.hasPermission("TASK_APPROVE") && !actor.isAdmin()) {
            throw new ApiException(HttpStatus.FORBIDDEN, "REVIEWER_ONLY",
                    "Only the assigned Reviewer, a user with TASK_APPROVE, or Admin fallback can approve this task.");
        }

        if (task.getStatus() == TaskStatus.IN_REVIEW) {
            task.setStatus(TaskStatus.QA_TESTING);
            task.setUpdatedBy(actor.userId());
            Task saved = taskRepository.save(task);
            logActivity(saved, "CODE_REVIEW_PASSED", "status",
                    TaskStatus.IN_REVIEW.name(), TaskStatus.QA_TESTING.name(),
                    "Code review passed — moved to QA Testing", actor.userId());
            notificationService.notifySafe(
                    saved.getAssigneeId(), saved.getId(), "CODE_REVIEW_PASSED",
                    "Code review passed: " + saved.getTaskKey(),
                    actor.fullName() + " approved \"" + saved.getTitle() + "\" -> moved to QA Testing.");
            syncProjectSummarySafe(project.projectId());
            Map<Long, UserSummaryDto> users = fetchUsersSafe(taskUserIds(saved));
            return toResponse(saved, project.projectName(), users);
        }

        if (task.getStatus() != TaskStatus.QA_TESTING) {
            throw new ApiException(HttpStatus.CONFLICT, "INVALID_STATUS_TRANSITION",
                    "Only tasks in Code Review (IN_REVIEW) or QA Testing (QA_TESTING) can be approved. Current status: "
                            + task.getStatus());
        }

        task.setStatus(TaskStatus.COMPLETED);
        task.setCompletedAt(Instant.now());
        task.setOverdue(false);
        task.setOverdueDetectedAt(null);
        task.setUpdatedBy(actor.userId());
        Task saved = taskRepository.save(task);

        logActivity(saved, "TASK_APPROVED", "status", TaskStatus.QA_TESTING.name(), TaskStatus.COMPLETED.name(),
                "QA passed and marked completed", actor.userId());
        notificationService.notifySafe(
                saved.getAssigneeId(), saved.getId(), "QA_PASSED",
                "QA passed: " + saved.getTaskKey(),
                actor.fullName() + " passed QA on \"" + saved.getTitle() + "\" -> Completed!");
        syncProjectSummarySafe(project.projectId());

        Map<Long, UserSummaryDto> users = fetchUsersSafe(taskUserIds(saved));
        return toResponse(saved, project.projectName(), users);
    }

    @Transactional
    public TaskResponse rejectTask(Long taskId, RejectTaskRequest request, AuthPrincipal actor) {
        Task task = findOrThrow(taskId);
        ProjectAccessCheckDto project = fetchProjectAccessOrThrow(task.getProjectId());

        if (actor.userId().equals(task.getAssigneeId())) {
            throw new ApiException(HttpStatus.FORBIDDEN, "SELF_APPROVAL_FORBIDDEN",
                    "Use Pull Back instead of Reject on your own task.");
        }
        boolean isReviewer = task.getReviewerId() != null && task.getReviewerId().equals(actor.userId());
        if (!isReviewer && !actor.hasPermission("TASK_REJECT") && !actor.isAdmin()) {
            throw new ApiException(HttpStatus.FORBIDDEN, "REVIEWER_ONLY",
                    "Only the assigned Reviewer, a user with TASK_REJECT, or Admin fallback can reject this task.");
        }

        TaskStatus prevStatus = task.getStatus();
        if (prevStatus != TaskStatus.IN_REVIEW && prevStatus != TaskStatus.QA_TESTING) {
            throw new ApiException(HttpStatus.CONFLICT, "INVALID_STATUS_TRANSITION",
                    "Only tasks in Code Review (IN_REVIEW) or QA Testing (QA_TESTING) can be rejected. Current status: " + prevStatus);
        }

        String reason = request.reason().trim();
        if (reason.isEmpty()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "REJECTION_REASON_REQUIRED",
                    "Rejection must include a reason");
        }

        task.setStatus(TaskStatus.IN_PROGRESS);
        task.setLastRejectionReason(reason);
        task.setSubmittedAt(null);
        task.setUpdatedBy(actor.userId());
        Task saved = taskRepository.save(task);

        String activityType = prevStatus == TaskStatus.QA_TESTING ? "QA_REJECTED" : "CODE_REVIEW_REJECTED";
        logActivity(saved, activityType, "status", prevStatus.name(), TaskStatus.IN_PROGRESS.name(),
                reason, actor.userId());
        String notifTitle = (prevStatus == TaskStatus.QA_TESTING ? "QA failed: " : "Code review rejected: ")
                + saved.getTaskKey();
        String notifMsg = actor.fullName() + " sent back \"" + saved.getTitle() + "\": " + reason;
        notificationService.notifySafe(saved.getAssigneeId(), saved.getId(), activityType, notifTitle, notifMsg);
        syncProjectSummarySafe(project.projectId());
        Map<Long, UserSummaryDto> users = fetchUsersSafe(taskUserIds(saved));
        return toResponse(saved, project.projectName(), users);
    }

    @Transactional
    public void deleteTask(Long taskId, AuthPrincipal actor) {
        Task task = findOrThrow(taskId);
        ProjectAccessCheckDto project = fetchProjectAccessOrThrow(task.getProjectId());
        requireManageProject(project, actor, "TASK_DELETE");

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
                    c.getContent(), c.getCreatedAt(), c.getUpdatedAt());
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
        Long targetUserId = actor.userId().equals(task.getAssigneeId()) ? task.getReviewerId() : task.getAssigneeId();
        if (targetUserId != null && !targetUserId.equals(actor.userId())) {
            notificationService.notifySafe(
                    targetUserId, task.getId(), "COMMENT_ADDED",
                    "New comment on " + task.getTaskKey(),
                    actor.fullName() + ": " + (content.length() > 100 ? content.substring(0, 97) + "..." : content));
        }

        return new TaskCommentResponse(
                saved.getId(), taskId, actor.userId(),
                actor.fullName(), actor.role(), saved.getContent(),
                saved.getCreatedAt(), saved.getUpdatedAt());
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
                    u != null ? u.fullName()
                            : (l.getPerformedBy() == 0L ? "System Scheduler" : "User #" + l.getPerformedBy()),
                    l.getCreatedAt());
        }).toList();
    }

    @Transactional(readOnly = true)
    public void syncProjectSummarySafe(Long projectId) {
        try {
            long total = taskRepository.countByProjectId(projectId);
            long completed = taskRepository.countByProjectIdAndStatus(projectId, TaskStatus.COMPLETED);
            long active = total - completed;
            projectServiceClient.syncTaskSummary(projectId,
                    new TaskSummarySyncRequest((int) total, (int) active, (int) completed));
        } catch (Exception ex) {
            log.warn("One-way task summary sync failed for project {}: {}", projectId, ex.getMessage());
        }
    }

    private void validateDates(LocalDate startDate, LocalDate dueDate) {
        if (dueDate.isBefore(startDate)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_TASK_DATES",
                    "Due date cannot be earlier than start date");
        }
    }

    private void requireManageProject(ProjectAccessCheckDto project, AuthPrincipal actor, String requiredPermission) {
        if (actor.hasPermission(requiredPermission)) {
            return;
        }
        throw new ApiException(HttpStatus.FORBIDDEN, "PROJECT_MANAGE_DENIED",
                "Missing required permission: " + requiredPermission);
    }

    private void requireTaskReadAccess(Task task, ProjectAccessCheckDto project, AuthPrincipal actor) {
        if (actor.isAdmin() || project.managerId().equals(actor.userId())) {
            return;
        }
        if (actor.userId().equals(task.getAssigneeId())) {
            return;
        }
        if (actor.userId().equals(task.getReviewerId())) {
            return;
        }
        if (task.getAssigneeId() == null && project.isMember(actor.userId())) {
            return;
        }
        throw new ApiException(HttpStatus.FORBIDDEN, "TASK_ACCESS_DENIED", "You do not have access to this task");
    }

    private ProjectAccessCheckDto fetchProjectAccessOrThrow(Long projectId) {
        try {
            return projectServiceClient.getProjectAccessCheck(projectId);
        } catch (FeignException.NotFound ex) {
            throw new ApiException(HttpStatus.NOT_FOUND, "PROJECT_NOT_FOUND",
                    "Project not found with id: " + projectId);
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
            if (t.getAssigneeId() != null)
                userIds.add(t.getAssigneeId());
            if (t.getReviewerId() != null)
                userIds.add(t.getReviewerId());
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

    private void logActivity(Task task, String type, String field, String oldVal, String newVal, String comment,
            Long actorId) {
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
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "TASK_NOT_FOUND",
                        "Task not found with id: " + id));
    }

    private Set<Long> taskUserIds(Task t) {
        Set<Long> ids = new HashSet<>();
        if (t.getAssigneeId() != null)
            ids.add(t.getAssigneeId());
        if (t.getReviewerId() != null)
            ids.add(t.getReviewerId());
        if (t.getCreatedBy() != null)
            ids.add(t.getCreatedBy());
        return ids;
    }

    private TaskResponse toResponse(Task t, String projectName, Map<Long, UserSummaryDto> users) {
        UserSummaryDto assignee = t.getAssigneeId() != null ? users.get(t.getAssigneeId()) : null;
        Long effectiveReviewerId = t.getReviewerId() != null ? t.getReviewerId() : t.getCreatedBy();
        UserSummaryDto reviewer = effectiveReviewerId != null ? users.get(effectiveReviewerId) : null;
        UserSummaryDto creator = users.get(t.getCreatedBy());
        return new TaskResponse(
                t.getId(),
                t.getTaskKey(),
                t.getProjectId(),
                projectName != null ? projectName : "Project #" + t.getProjectId(),
                t.getTitle(),
                t.getDescription(),
                t.getAssigneeId(),
                t.getAssigneeId() == null ? "Unassigned"
                        : (assignee != null ? assignee.fullName() : "User #" + t.getAssigneeId()),
                assignee != null ? assignee.email() : null,
                effectiveReviewerId,
                reviewer != null ? reviewer.fullName()
                        : (effectiveReviewerId != null ? "User #" + effectiveReviewerId : "Not Assigned"),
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
                t.getUpdatedAt(),
                t.getParentTaskId(),
                taskRepository.countByParentTaskId(t.getId()),
                t.getSprintId());
    }

    private String generateTempKey() {
        return "TMP-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();
    }

    private String trimToNull(String value) {
        if (value == null)
            return null;
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }
}
