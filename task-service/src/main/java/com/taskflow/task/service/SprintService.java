package com.taskflow.task.service;

import com.taskflow.task.client.ProjectServiceClient;
import com.taskflow.task.dto.CreateSprintRequest;
import com.taskflow.task.dto.ProjectAccessCheckDto;
import com.taskflow.task.dto.SprintResponse;
import com.taskflow.task.entity.Sprint;
import com.taskflow.task.entity.SprintStatus;
import com.taskflow.task.entity.Task;
import com.taskflow.task.entity.TaskStatus;
import com.taskflow.task.exception.ApiException;
import com.taskflow.task.repository.SprintRepository;
import com.taskflow.task.repository.TaskRepository;
import com.taskflow.task.security.AuthPrincipal;
import feign.FeignException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
public class SprintService {

    private final SprintRepository sprintRepository;
    private final TaskRepository taskRepository;
    private final ProjectServiceClient projectServiceClient;

    public SprintService(SprintRepository sprintRepository,
                         TaskRepository taskRepository,
                         ProjectServiceClient projectServiceClient) {
        this.sprintRepository = sprintRepository;
        this.taskRepository = taskRepository;
        this.projectServiceClient = projectServiceClient;
    }

    @Transactional(readOnly = true)
    public List<SprintResponse> listByProject(Long projectId, AuthPrincipal actor) {
        ProjectAccessCheckDto project = fetchProjectAccessOrThrow(projectId);
        if (!actor.isAdmin() && !project.isMemberOrManager(actor.userId())) {
            throw new ApiException(HttpStatus.FORBIDDEN, "PROJECT_ACCESS_DENIED",
                    "You do not have access to this project");
        }
        return sprintRepository.findByProjectIdOrderByStartDateDescIdDesc(projectId).stream()
                .map(this::toResponse)
                .toList();
    }

    @Transactional
    public SprintResponse createSprint(CreateSprintRequest request, AuthPrincipal actor) {
        requireManagePermission(actor);
        fetchProjectAccessOrThrow(request.projectId());
        if (request.endDate().isBefore(request.startDate())) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_DATES",
                    "Sprint end date cannot be before start date");
        }
        Sprint sprint = new Sprint();
        sprint.setProjectId(request.projectId());
        sprint.setName(request.name().trim());
        sprint.setGoal(request.goal() == null || request.goal().isBlank() ? null : request.goal().trim());
        sprint.setStartDate(request.startDate());
        sprint.setEndDate(request.endDate());
        sprint.setStatus(SprintStatus.PLANNED);
        sprint.setCreatedBy(actor.userId());
        return toResponse(sprintRepository.save(sprint));
    }

    @Transactional
    public SprintResponse startSprint(Long sprintId, AuthPrincipal actor) {
        requireManagePermission(actor);
        Sprint sprint = findOrThrow(sprintId);
        if (sprint.getStatus() == SprintStatus.COMPLETED) {
            throw new ApiException(HttpStatus.CONFLICT, "SPRINT_COMPLETED",
                    "Cannot start a completed sprint");
        }
        if (sprint.getStatus() != SprintStatus.ACTIVE
                && sprintRepository.existsByProjectIdAndStatus(sprint.getProjectId(), SprintStatus.ACTIVE)) {
            throw new ApiException(HttpStatus.CONFLICT, "ACTIVE_SPRINT_EXISTS",
                    "Another sprint is already active in this project. Complete it first.");
        }
        sprint.setStatus(SprintStatus.ACTIVE);
        return toResponse(sprintRepository.save(sprint));
    }

    @Transactional
    public SprintResponse completeSprint(Long sprintId, AuthPrincipal actor) {
        requireManagePermission(actor);
        Sprint sprint = findOrThrow(sprintId);
        if (sprint.getStatus() == SprintStatus.COMPLETED) {
            return toResponse(sprint);
        }
        // Real Jira behavior: unfinished tasks move back to Product Backlog automatically
        List<Task> sprintTasks = taskRepository.findBySprintId(sprintId);
        for (Task t : sprintTasks) {
            if (t.getStatus() != TaskStatus.COMPLETED) {
                t.setSprintId(null);
                t.setUpdatedBy(actor.userId());
                taskRepository.save(t);
            }
        }
        sprint.setStatus(SprintStatus.COMPLETED);
        return toResponse(sprintRepository.save(sprint));
    }

    @Transactional
    public void assignTaskToSprint(Long taskId, Long sprintId, AuthPrincipal actor) {
        requireManagePermission(actor);
        Task task = taskRepository.findById(taskId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "TASK_NOT_FOUND",
                        "Task not found with id: " + taskId));
        if (sprintId != null) {
            Sprint sprint = findOrThrow(sprintId);
            if (!sprint.getProjectId().equals(task.getProjectId())) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "SPRINT_PROJECT_MISMATCH",
                        "Task and Sprint must belong to the same project");
            }
            if (sprint.getStatus() == SprintStatus.COMPLETED) {
                throw new ApiException(HttpStatus.CONFLICT, "SPRINT_COMPLETED",
                        "Cannot move tasks into a completed sprint");
            }
        }
        task.setSprintId(sprintId);
        task.setUpdatedBy(actor.userId());
        taskRepository.save(task);
    }

    @Transactional
    public void deleteSprint(Long sprintId, AuthPrincipal actor) {
        requireManagePermission(actor);
        Sprint sprint = findOrThrow(sprintId);
        sprintRepository.delete(sprint);
    }

    private SprintResponse toResponse(Sprint s) {
        List<Task> tasks = taskRepository.findBySprintId(s.getId());
        long total = tasks.size();
        long todo = tasks.stream().filter(t -> t.getStatus() == TaskStatus.TODO).count();
        long inProgress = tasks.stream().filter(t -> t.getStatus() == TaskStatus.IN_PROGRESS).count();
        long review = tasks.stream()
                .filter(t -> t.getStatus() == TaskStatus.IN_REVIEW || t.getStatus() == TaskStatus.QA_TESTING)
                .count();
        long completed = tasks.stream().filter(t -> t.getStatus() == TaskStatus.COMPLETED).count();
        return new SprintResponse(
                s.getId(), s.getProjectId(), s.getName(), s.getGoal(),
                s.getStartDate(), s.getEndDate(), s.getStatus(),
                total, todo, inProgress, review, completed,
                s.getCreatedBy(), s.getCreatedAt(), s.getUpdatedAt()
        );
    }

    private Sprint findOrThrow(Long id) {
        return sprintRepository.findById(id)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "SPRINT_NOT_FOUND",
                        "Sprint not found with id: " + id));
    }

    private void requireManagePermission(AuthPrincipal actor) {
        if (!actor.isAdmin() && !actor.hasPermission("TASK_CREATE")) {
            throw new ApiException(HttpStatus.FORBIDDEN, "PERMISSION_DENIED",
                    "Only Admin, Manager, PO, Scrum Master, or Team Lead can manage sprints");
        }
    }

    private ProjectAccessCheckDto fetchProjectAccessOrThrow(Long projectId) {
        try {
            return projectServiceClient.getProjectAccessCheck(projectId);
        } catch (FeignException.NotFound ex) {
            throw new ApiException(HttpStatus.NOT_FOUND, "PROJECT_NOT_FOUND",
                    "Project not found with id: " + projectId);
        }
    }
}
