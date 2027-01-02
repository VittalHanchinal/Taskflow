package com.taskflow.task.service;

import com.taskflow.task.client.AuthServiceClient;
import com.taskflow.task.client.ProjectServiceClient;
import com.taskflow.task.dto.*;
import com.taskflow.task.entity.Task;
import com.taskflow.task.entity.TaskPriority;
import com.taskflow.task.entity.TaskStatus;
import com.taskflow.task.exception.ApiException;
import com.taskflow.task.repository.TaskRepository;
import com.taskflow.task.security.AuthPrincipal;
import feign.FeignException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
public class AnalyticsService {

    private static final Logger log = LoggerFactory.getLogger(AnalyticsService.class);

    private final TaskRepository taskRepository;
    private final ProjectServiceClient projectServiceClient;
    private final AuthServiceClient authServiceClient;

    public AnalyticsService(TaskRepository taskRepository,
                            ProjectServiceClient projectServiceClient,
                            AuthServiceClient authServiceClient) {
        this.taskRepository = taskRepository;
        this.projectServiceClient = projectServiceClient;
        this.authServiceClient = authServiceClient;
    }

    @Transactional(readOnly = true)
    public ProjectProgressResponse getProjectProgress(Long projectId, AuthPrincipal actor) {
        ProjectAccessCheckDto project;
        try {
            project = projectServiceClient.getProjectAccessCheck(projectId);
        } catch (FeignException.NotFound ex) {
            throw new ApiException(HttpStatus.NOT_FOUND, "PROJECT_NOT_FOUND", "Project not found with id: " + projectId);
        }

        if (!actor.isAdmin() && !project.isMemberOrManager(actor.userId())) {
            throw new ApiException(HttpStatus.FORBIDDEN, "PROJECT_ACCESS_DENIED", "You do not have access to this project");
        }

        long total = taskRepository.countByProjectId(projectId);
        long todo = taskRepository.countByProjectIdAndStatus(projectId, TaskStatus.TODO);
        long inProgress = taskRepository.countByProjectIdAndStatus(projectId, TaskStatus.IN_PROGRESS);
        long inReview = taskRepository.countByProjectIdAndStatus(projectId, TaskStatus.IN_REVIEW)
                + taskRepository.countByProjectIdAndStatus(projectId, TaskStatus.QA_TESTING);
        long completed = taskRepository.countByProjectIdAndStatus(projectId, TaskStatus.COMPLETED);
        long overdue = taskRepository.countOverdueByProjectId(projectId, LocalDate.now());

        BigDecimal percentage = calculatePercentage(completed, total);
        return new ProjectProgressResponse(projectId, total, todo, inProgress, inReview, completed, overdue, percentage);
    }

    @Transactional(readOnly = true)
    public List<EmployeeWorkloadResponse> getEmployeeWorkloads(AuthPrincipal actor) {
        List<Task> scopedTasks = loadScopedTasks(actor);
        if (scopedTasks.isEmpty()) {
            return List.of();
        }

        Map<Long, List<Task>> byEmployee = scopedTasks.stream()
                .filter(t -> t.getAssigneeId() != null)
                .collect(Collectors.groupingBy(Task::getAssigneeId));
        Map<Long, UserSummaryDto> users = fetchUsersSafe(byEmployee.keySet());

        return byEmployee.entrySet().stream()
                .map(entry -> buildWorkload(entry.getKey(), users.get(entry.getKey()), entry.getValue()))
                .sorted(Comparator.comparingLong(EmployeeWorkloadResponse::totalAssignedTasks).reversed())
                .toList();
    }

    @Transactional(readOnly = true)
    public EmployeeWorkloadResponse getMyWorkload(AuthPrincipal actor) {
        List<Task> tasks = taskRepository.findByAssigneeId(actor.userId());
        UserSummaryDto self = new UserSummaryDto(actor.userId(), actor.fullName(), actor.email(), actor.role(), null, true);
        return buildWorkload(actor.userId(), self, tasks);
    }

    @Transactional(readOnly = true)
    public DashboardStatsResponse getDashboardStats(AuthPrincipal actor) {
        List<Task> tasks = actor.isEmployee()
                ? taskRepository.findByAssigneeId(actor.userId())
                : loadScopedTasks(actor);

        LocalDate today = LocalDate.now();
        long total = tasks.size();
        long pending = tasks.stream().filter(t -> t.getStatus() == TaskStatus.TODO).count();
        long inProgress = tasks.stream().filter(t -> t.getStatus() == TaskStatus.IN_PROGRESS).count();
        long inReview = tasks.stream().filter(t -> t.getStatus() == TaskStatus.IN_REVIEW || t.getStatus() == TaskStatus.QA_TESTING).count();
        long completed = tasks.stream().filter(t -> t.getStatus() == TaskStatus.COMPLETED).count();
        long overdue = tasks.stream().filter(t -> t.getStatus() != TaskStatus.COMPLETED && t.getDueDate().isBefore(today)).count();
        long highActive = tasks.stream().filter(t -> t.getStatus() != TaskStatus.COMPLETED && t.getPriority() == TaskPriority.HIGH).count();
        long criticalActive = tasks.stream().filter(t -> t.getStatus() != TaskStatus.COMPLETED && t.getPriority() == TaskPriority.CRITICAL).count();

        return new DashboardStatsResponse(total, pending, inProgress, inReview, completed, overdue, highActive, criticalActive);
    }

    private BigDecimal calculatePercentage(long completed, long total) {
        if (total == 0) {
            return BigDecimal.ZERO;
        }
        return BigDecimal.valueOf(completed)
                .multiply(BigDecimal.valueOf(100))
                .divide(BigDecimal.valueOf(total), 2, RoundingMode.HALF_UP);
    }

    private EmployeeWorkloadResponse buildWorkload(Long employeeId, UserSummaryDto user, List<Task> tasks) {
        LocalDate today = LocalDate.now();
        long total = tasks.size();
        long pending = tasks.stream().filter(t -> t.getStatus() == TaskStatus.TODO).count();
        long inProgress = tasks.stream().filter(t -> t.getStatus() == TaskStatus.IN_PROGRESS).count();
        long inReview = tasks.stream().filter(t -> t.getStatus() == TaskStatus.IN_REVIEW || t.getStatus() == TaskStatus.QA_TESTING).count();
        long completed = tasks.stream().filter(t -> t.getStatus() == TaskStatus.COMPLETED).count();
        long overdue = tasks.stream().filter(t -> t.getStatus() != TaskStatus.COMPLETED && t.getDueDate().isBefore(today)).count();

        return new EmployeeWorkloadResponse(
                employeeId,
                user != null ? user.fullName() : "User #" + employeeId,
                user != null ? user.email() : null,
                user != null ? user.jobTitle() : null,
                total, pending, inProgress, inReview, completed, overdue
        );
    }

    private List<Task> loadScopedTasks(AuthPrincipal actor) {
        if (actor.isAdmin()) {
            return taskRepository.findAll();
        }
        List<Long> accessibleProjects = projectServiceClient.getAccessibleProjectIds(actor.userId(), actor.role());
        if (accessibleProjects.isEmpty()) {
            return List.of();
        }
        return taskRepository.findByProjectIdIn(accessibleProjects);
    }

    private Map<Long, UserSummaryDto> fetchUsersSafe(Set<Long> ids) {
        if (ids == null || ids.isEmpty()) {
            return Map.of();
        }
        try {
            return authServiceClient.getUsersBatch(new BatchUserLookupRequest(new ArrayList<>(ids))).stream()
                    .collect(Collectors.toMap(UserSummaryDto::id, Function.identity(), (a, b) -> a));
        } catch (Exception ex) {
            log.warn("Unable to enrich workload user profiles: {}", ex.getMessage());
            return Map.of();
        }
    }
}
