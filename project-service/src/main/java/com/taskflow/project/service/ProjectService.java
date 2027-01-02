package com.taskflow.project.service;

import com.taskflow.project.client.AuthServiceClient;
import com.taskflow.project.repository.TeamMemberRepository;
import com.taskflow.project.dto.*;
import com.taskflow.project.entity.Project;
import com.taskflow.project.entity.ProjectAuditLog;
import com.taskflow.project.entity.ProjectMember;
import com.taskflow.project.entity.ProjectMemberRole;
import com.taskflow.project.entity.ProjectStatus;
import com.taskflow.project.exception.ApiException;
import com.taskflow.project.repository.ProjectAuditLogRepository;
import com.taskflow.project.repository.ProjectMemberRepository;
import com.taskflow.project.repository.ProjectRepository;
import com.taskflow.project.repository.ProjectTeamRepository;
import com.taskflow.project.security.AuthPrincipal;
import feign.FeignException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
public class ProjectService {

    private static final Logger log = LoggerFactory.getLogger(ProjectService.class);
    private static final Set<String> ALLOWED_SORTS = Set.of("id", "name", "projectCode", "startDate", "endDate",
            "status", "completionPercentage", "createdAt", "updatedAt");

    private final ProjectRepository projectRepository;
    private final ProjectMemberRepository memberRepository;
    private final ProjectAuditLogRepository auditLogRepository;
    private final AuthServiceClient authServiceClient;
    private final TeamMemberRepository teamMemberRepository;
    private final ProjectTeamRepository projectTeamRepository;

    public ProjectService(ProjectRepository projectRepository,
            ProjectMemberRepository memberRepository,
            ProjectAuditLogRepository auditLogRepository,
            AuthServiceClient authServiceClient,
            TeamMemberRepository teamMemberRepository,
            ProjectTeamRepository projectTeamRepository) {
        this.projectRepository = projectRepository;
        this.memberRepository = memberRepository;
        this.auditLogRepository = auditLogRepository;
        this.authServiceClient = authServiceClient;
        this.teamMemberRepository = teamMemberRepository;
        this.projectTeamRepository = projectTeamRepository;
    }

    @Transactional
    public ProjectResponse createProject(CreateProjectRequest request, AuthPrincipal actor) {
        validateDates(request.startDate(), request.endDate());

        String normalizedCode = request.projectCode().trim().toUpperCase();
        if (projectRepository.existsByProjectCodeIgnoreCase(normalizedCode)) {
            throw new ApiException(HttpStatus.CONFLICT, "PROJECT_CODE_EXISTS",
                    "Project code '" + normalizedCode + "' is already in use");
        }

        Long managerId;
        if (actor.isAdmin()) {
            managerId = request.managerId() != null ? request.managerId() : actor.userId();
            UserSummaryDto manager = fetchUserOrThrow(managerId);
            if (!manager.active()) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "INACTIVE_MANAGER",
                        "Selected Project Manager account is deactivated");
            }
            if (!"PROJECT_MANAGER".equals(manager.role()) && !"ADMIN".equals(manager.role())) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_MANAGER_ROLE",
                        "Selected user must have PROJECT_MANAGER or ADMIN role");
            }
        } else {
            managerId = actor.userId();
        }

        Project project = new Project();
        project.setProjectCode(normalizedCode);
        project.setName(request.name().trim());
        project.setDescription(trimToNull(request.description()));
        project.setStartDate(request.startDate());
        project.setEndDate(request.endDate());
        project.setStatus(request.status() != null ? request.status() : ProjectStatus.PLANNED);
        project.setManagerId(managerId);
        project.setCreatedBy(actor.userId());
        project.setUpdatedBy(actor.userId());

        Project saved = projectRepository.save(project);
        recordAudit(saved, "PROJECT_CREATED",
                "Created project " + saved.getProjectCode() + " (" + saved.getName() + ")", actor.userId());

        Map<Long, UserSummaryDto> users = fetchUsersSafe(Set.of(managerId));
        return toProjectResponse(saved, users.get(managerId), 0L);
    }

    @Transactional(readOnly = true)
    public PageResponse<ProjectResponse> listProjects(ProjectStatus status, String search,
            int page, int size, String sortBy, String sortDir,
            AuthPrincipal actor) {
        String safeSort = ALLOWED_SORTS.contains(sortBy) ? sortBy : "updatedAt";
        Sort.Direction dir = "asc".equalsIgnoreCase(sortDir) ? Sort.Direction.ASC : Sort.Direction.DESC;
        Pageable pageable = PageRequest.of(Math.max(0, page), Math.min(Math.max(1, size), 100), Sort.by(dir, safeSort));

        Page<Project> projectsPage = projectRepository.searchAccessible(
                actor.userId(), actor.isAdmin(), status, search == null ? null : search.trim(), pageable);
        Set<Long> managerIds = projectsPage.getContent().stream().map(Project::getManagerId)
                .collect(Collectors.toSet());
        Map<Long, UserSummaryDto> managers = fetchUsersSafe(managerIds);

        Page<ProjectResponse> mapped = projectsPage.map(p -> toProjectResponse(p, managers.get(p.getManagerId()),
                memberRepository.countByProjectId(p.getId())));
        return PageResponse.from(mapped);
    }

    @Transactional(readOnly = true)
    public List<ProjectResponse> getMyProjects(AuthPrincipal actor) {
        List<Project> projects = projectRepository.findAssignedProjects(actor.userId());
        Set<Long> managerIds = projects.stream().map(Project::getManagerId).collect(Collectors.toSet());
        Map<Long, UserSummaryDto> managers = fetchUsersSafe(managerIds);
        return projects.stream()
                .map(p -> toProjectResponse(p, managers.get(p.getManagerId()),
                        memberRepository.countByProjectId(p.getId())))
                .toList();
    }

    @Transactional(readOnly = true)
    public ProjectResponse getProjectById(Long id, AuthPrincipal actor) {
        Project project = findOrThrow(id);
        requireViewAccess(project, actor);
        Map<Long, UserSummaryDto> managers = fetchUsersSafe(Set.of(project.getManagerId()));
        long memberCount = memberRepository.countByProjectId(project.getId());
        return toProjectResponse(project, managers.get(project.getManagerId()), memberCount);
    }

    @Transactional
    public ProjectResponse updateProject(Long id, UpdateProjectRequest request, AuthPrincipal actor) {
        Project project = findOrThrow(id);
        requireManageAccess(project, actor);
        validateDates(request.startDate(), request.endDate());

        String details = String.format("Updated project '%s' -> '%s', status %s -> %s, dates %s..%s",
                project.getName(), request.name().trim(),
                project.getStatus(), request.status(),
                request.startDate(), request.endDate());

        project.setName(request.name().trim());
        project.setDescription(trimToNull(request.description()));
        project.setStartDate(request.startDate());
        project.setEndDate(request.endDate());
        project.setStatus(request.status());
        project.setUpdatedBy(actor.userId());

        Project saved = projectRepository.save(project);
        recordAudit(saved, "PROJECT_UPDATED", details, actor.userId());

        Map<Long, UserSummaryDto> managers = fetchUsersSafe(Set.of(saved.getManagerId()));
        return toProjectResponse(saved, managers.get(saved.getManagerId()),
                memberRepository.countByProjectId(saved.getId()));
    }

    @Transactional
    public ProjectResponse assignManager(Long id, Long newManagerId, AuthPrincipal actor) {
        Project project = findOrThrow(id);
        UserSummaryDto manager = fetchUserOrThrow(newManagerId);
        if (!manager.active()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INACTIVE_MANAGER",
                    "Selected manager account is deactivated");
        }
        if (!"PROJECT_MANAGER".equals(manager.role()) && !"ADMIN".equals(manager.role())) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_MANAGER_ROLE",
                    "User must have PROJECT_MANAGER or ADMIN role");
        }

        Long oldManagerId = project.getManagerId();
        project.setManagerId(newManagerId);
        project.setUpdatedBy(actor.userId());
        Project saved = projectRepository.save(project);

        recordAudit(saved, "MANAGER_ASSIGNED",
                "Changed manager from user ID " + oldManagerId + " to " + manager.fullName() + " (ID " + newManagerId
                        + ")",
                actor.userId());

        return toProjectResponse(saved, manager, memberRepository.countByProjectId(saved.getId()));
    }

    @Transactional
    public void deleteProject(Long id, AuthPrincipal actor) {
        Project project = findOrThrow(id);
        if (project.getActiveTasks() > 0) {
            throw new ApiException(
                    HttpStatus.CONFLICT,
                    "ACTIVE_TASKS_EXIST",
                    "Cannot delete project while " + project.getActiveTasks()
                            + " active task(s) exist. Complete or remove them first.");
        }
        projectRepository.delete(project);
        log.info("Project {} ({}) deleted by admin user {}", id, project.getProjectCode(), actor.userId());
    }

    @Transactional(readOnly = true)
    public List<ProjectMemberResponse> getMembers(Long projectId, AuthPrincipal actor) {
        Project project = findOrThrow(projectId);
        requireViewAccess(project, actor);
        List<ProjectMember> members = memberRepository.findByProjectIdOrderByJoinedAtAsc(projectId);
        if (members.isEmpty()) {
            return List.of();
        }
        Set<Long> userIds = members.stream().map(ProjectMember::getUserId).collect(Collectors.toSet());
        Map<Long, UserSummaryDto> users = fetchUsersSafe(userIds);
        return members.stream().map(m -> {
            UserSummaryDto u = users.get(m.getUserId());
            return new ProjectMemberResponse(
                    m.getId(),
                    projectId,
                    m.getUserId(),
                    u != null ? u.fullName() : "User #" + m.getUserId(),
                    u != null ? u.email() : "unknown",
                    u != null ? u.role() : "UNKNOWN",
                    u != null ? u.jobTitle() : null,
                    u != null && u.active(),
                    m.getProjectRole(),
                    m.getJoinedAt());
        }).toList();
    }

    @Transactional
    public ProjectMemberResponse addMember(Long projectId, AddProjectMemberRequest request, AuthPrincipal actor) {
        Project project = findOrThrow(projectId);
        requireManageAccess(project, actor);

        UserSummaryDto user = fetchUserOrThrow(request.userId());
        if (!user.active()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INACTIVE_USER",
                    "Cannot add a deactivated user to a project");
        }
        if (!"ADMIN".equals(user.role()) && !teamMemberRepository.existsByUserId(user.id())) {
            throw new ApiException(
                    HttpStatus.BAD_REQUEST,
                    "USER_NOT_IN_ANY_TEAM",
                    "This user must belong to a team before being added to a project.");
        }
        if (memberRepository.existsByProjectIdAndUserId(projectId, user.id())) {
            throw new ApiException(
                    HttpStatus.CONFLICT,
                    "DUPLICATE_MEMBER",
                    "User is already a member of this project");
        }

        ProjectMember member = new ProjectMember();
        member.setProject(project);
        member.setUserId(user.id());
        member.setProjectRole(request.projectRole() != null ? request.projectRole() : ProjectMemberRole.MEMBER);
        member.setAddedBy(actor.userId());

        ProjectMember saved = memberRepository.save(member);
        recordAudit(project, "MEMBER_ADDED",
                "Added member " + user.fullName() + " (" + user.email() + ") as " + saved.getProjectRole(),
                actor.userId());

        return new ProjectMemberResponse(
                saved.getId(),
                projectId,
                user.id(),
                user.fullName(),
                user.email(),
                user.role(),
                user.jobTitle(),
                user.active(),
                saved.getProjectRole(),
                saved.getJoinedAt());
    }

    @Transactional
    public void removeMember(Long projectId, Long userId, AuthPrincipal actor) {
        Project project = findOrThrow(projectId);
        requireManageAccess(project, actor);

        ProjectMember member = memberRepository.findByProjectIdAndUserId(projectId, userId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "MEMBER_NOT_FOUND",
                        "User is not a member of this project"));
        memberRepository.delete(member);
        recordAudit(project, "MEMBER_REMOVED", "Removed user ID " + userId + " from project", actor.userId());
    }

    @Transactional(readOnly = true)
    public List<ProjectAuditResponse> getAuditLogs(Long projectId, AuthPrincipal actor) {
        Project project = findOrThrow(projectId);
        requireManageAccess(project, actor);
        List<ProjectAuditLog> logs = auditLogRepository.findByProjectIdOrderByCreatedAtDesc(projectId);
        Set<Long> actorIds = logs.stream().map(ProjectAuditLog::getPerformedBy).collect(Collectors.toSet());
        Map<Long, UserSummaryDto> users = fetchUsersSafe(actorIds);
        return logs.stream().map(l -> {
            UserSummaryDto u = users.get(l.getPerformedBy());
            return new ProjectAuditResponse(
                    l.getId(), projectId, l.getAction(), l.getDetails(),
                    l.getPerformedBy(), u != null ? u.fullName() : "User #" + l.getPerformedBy(),
                    l.getCreatedAt());
        }).toList();
    }

    @Transactional(readOnly = true)
    public ProjectStatsResponse getStats(AuthPrincipal actor) {
        if (actor.isAdmin()) {
            return new ProjectStatsResponse(
                    projectRepository.count(),
                    projectRepository.countByStatus(ProjectStatus.PLANNED),
                    projectRepository.countByStatus(ProjectStatus.ACTIVE),
                    projectRepository.countByStatus(ProjectStatus.ON_HOLD),
                    projectRepository.countByStatus(ProjectStatus.COMPLETED),
                    projectRepository.countByStatus(ProjectStatus.CANCELLED));
        }
        Long managerId = actor.userId();
        return new ProjectStatsResponse(
                projectRepository.countByManagerId(managerId),
                projectRepository.countByManagerIdAndStatus(managerId, ProjectStatus.PLANNED),
                projectRepository.countByManagerIdAndStatus(managerId, ProjectStatus.ACTIVE),
                projectRepository.countByManagerIdAndStatus(managerId, ProjectStatus.ON_HOLD),
                projectRepository.countByManagerIdAndStatus(managerId, ProjectStatus.COMPLETED),
                projectRepository.countByManagerIdAndStatus(managerId, ProjectStatus.CANCELLED));
    }

    @Transactional(readOnly = true)
    public ProjectAccessCheckResponse getAccessCheck(Long projectId) {
        Project project = findOrThrow(projectId);
        List<Long> memberIds = memberRepository.findByProjectIdOrderByJoinedAtAsc(projectId).stream()
                .map(ProjectMember::getUserId)
                .toList();
        return new ProjectAccessCheckResponse(
                project.getId(),
                project.getProjectCode(),
                project.getName(),
                project.getStatus(),
                project.getManagerId(),
                memberIds);
    }

    @Transactional(readOnly = true)
    public List<Long> getAccessibleProjectIds(Long userId, String role) {
        if ("ADMIN".equals(role)) {
            return projectRepository.findAll().stream().map(Project::getId).toList();
        }
        return projectRepository.findAccessibleProjectIds(userId);
    }

    @Transactional
    public void syncTaskSummary(Long projectId, TaskSummarySyncRequest request) {
        Project project = findOrThrow(projectId);
        project.setTotalTasks(request.totalTasks());
        project.setActiveTasks(request.activeTasks());
        project.setCompletedTasks(request.completedTasks());
        if (request.totalTasks() == 0) {
            project.setCompletionPercentage(BigDecimal.ZERO);
        } else {
            BigDecimal pct = BigDecimal.valueOf(request.completedTasks())
                    .multiply(BigDecimal.valueOf(100))
                    .divide(BigDecimal.valueOf(request.totalTasks()), 2, RoundingMode.HALF_UP);
            project.setCompletionPercentage(pct);
        }
        projectRepository.save(project);
    }

    private void validateDates(java.time.LocalDate startDate, java.time.LocalDate endDate) {
        if (endDate.isBefore(startDate)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_PROJECT_DATES",
                    "End date cannot be earlier than start date");
        }
    }

    private void requireViewAccess(Project project, AuthPrincipal actor) {
        if (actor.isAdmin() || project.getManagerId().equals(actor.userId())) {
            return;
        }
        if (memberRepository.existsByProjectIdAndUserId(project.getId(), actor.userId())) {
            return;
        }
        throw new ApiException(HttpStatus.FORBIDDEN, "PROJECT_ACCESS_DENIED", "You do not have access to this project");
    }

    private void requireManageAccess(Project project, AuthPrincipal actor) {
        if (actor.isAdmin()
                || actor.hasPermission("PROJECT_EDIT")
                || actor.hasPermission("PROJECT_MEMBER_MANAGE")
                || project.getManagerId().equals(actor.userId())) {
            return;
        }
        throw new ApiException(HttpStatus.FORBIDDEN, "PROJECT_MANAGE_DENIED",
                "You do not have permission to modify this project");
    }

    private Project findOrThrow(Long id) {
        return projectRepository.findById(id)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "PROJECT_NOT_FOUND",
                        "Project not found with id: " + id));
    }

    private UserSummaryDto fetchUserOrThrow(Long userId) {
        try {
            return authServiceClient.getUserSummary(userId);
        } catch (FeignException.NotFound ex) {
            throw new ApiException(HttpStatus.NOT_FOUND, "USER_NOT_FOUND", "User not found with id: " + userId);
        }
    }

    private Map<Long, UserSummaryDto> fetchUsersSafe(Set<Long> userIds) {
        if (userIds == null || userIds.isEmpty()) {
            return Map.of();
        }
        try {
            return authServiceClient.getUsersBatch(new BatchUserLookupRequest(new ArrayList<>(userIds))).stream()
                    .collect(Collectors.toMap(UserSummaryDto::id, Function.identity(), (a, b) -> a));
        } catch (Exception ex) {
            log.warn("Unable to enrich users from Auth Service: {}", ex.getMessage());
            return Map.of();
        }
    }

    private void recordAudit(Project project, String action, String details, Long actorId) {
        ProjectAuditLog audit = new ProjectAuditLog();
        audit.setProject(project);
        audit.setAction(action);
        audit.setDetails(details);
        audit.setPerformedBy(actorId);
        auditLogRepository.save(audit);
    }

    private ProjectResponse toProjectResponse(Project p, UserSummaryDto manager, long memberCount) {
        return new ProjectResponse(
                p.getId(),
                p.getProjectCode(),
                p.getName(),
                p.getDescription(),
                p.getStartDate(),
                p.getEndDate(),
                p.getStatus(),
                p.getManagerId(),
                manager != null ? manager.fullName() : "User #" + p.getManagerId(),
                manager != null ? manager.email() : null,
                memberCount,
                p.getTotalTasks(),
                p.getActiveTasks(),
                p.getCompletedTasks(),
                p.getCompletionPercentage(),
                p.getCreatedBy(),
                p.getUpdatedBy(),
                p.getCreatedAt(),
                p.getUpdatedAt(),
                projectTeamRepository.countByProjectId(p.getId()));
    }

    private String trimToNull(String value) {
        if (value == null)
            return null;
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }
}
