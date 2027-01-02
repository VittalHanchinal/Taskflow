package com.taskflow.project.service;

import com.taskflow.project.client.AuthServiceClient;
import com.taskflow.project.dto.*;
import com.taskflow.project.entity.Project;
import com.taskflow.project.entity.ProjectMemberRole;
import com.taskflow.project.entity.ProjectStatus;
import com.taskflow.project.entity.ProjectTeam;
import com.taskflow.project.entity.Team;
import com.taskflow.project.entity.TeamMember;
import com.taskflow.project.entity.TeamMemberRole;
import com.taskflow.project.exception.ApiException;
import com.taskflow.project.repository.ProjectMemberRepository;
import com.taskflow.project.repository.ProjectRepository;
import com.taskflow.project.repository.ProjectTeamRepository;
import com.taskflow.project.repository.TeamMemberRepository;
import com.taskflow.project.repository.TeamRepository;
import com.taskflow.project.security.AuthPrincipal;
import feign.FeignException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
public class TeamService {

    private static final Logger log = LoggerFactory.getLogger(TeamService.class);

    private static final Set<TeamMemberRole> LEADERSHIP_ROLES = Set.of(
            TeamMemberRole.MANAGER,
            TeamMemberRole.PRODUCT_OWNER,
            TeamMemberRole.SCRUM_MASTER,
            TeamMemberRole.TEAM_LEAD);

    private final TeamRepository teamRepository;
    private final TeamMemberRepository teamMemberRepository;
    private final ProjectMemberRepository projectMemberRepository;
    private final ProjectTeamRepository projectTeamRepository;
    private final ProjectRepository projectRepository;
    private final ProjectService projectService;
    private final AuthServiceClient authServiceClient;

    public TeamService(TeamRepository teamRepository,
            TeamMemberRepository teamMemberRepository,
            ProjectMemberRepository projectMemberRepository,
            ProjectTeamRepository projectTeamRepository,
            ProjectRepository projectRepository,
            ProjectService projectService,
            AuthServiceClient authServiceClient) {
        this.teamRepository = teamRepository;
        this.teamMemberRepository = teamMemberRepository;
        this.projectMemberRepository = projectMemberRepository;
        this.projectTeamRepository = projectTeamRepository;
        this.projectRepository = projectRepository;
        this.projectService = projectService;
        this.authServiceClient = authServiceClient;
    }

    @Transactional(readOnly = true)
    public List<TeamResponse> listTeams(String search, AuthPrincipal actor) {
        List<Team> teams = teamRepository.findAccessibleTeams(
                actor.userId(), actor.isAdmin(), search == null ? null : search.trim());
        Set<Long> leadIds = teams.stream()
                .map(Team::getLeadId)
                .filter(Objects::nonNull)
                .collect(Collectors.toSet());
        Map<Long, UserSummaryDto> leads = fetchUsersSafe(leadIds);

        return teams.stream().map(t -> {
            UserSummaryDto lead = t.getLeadId() != null ? leads.get(t.getLeadId()) : null;
            return new TeamResponse(
                    t.getId(),
                    t.getName(),
                    t.getDescription(),
                    t.getLeadId(),
                    lead != null ? lead.fullName() : (t.getLeadId() != null ? "User #" + t.getLeadId() : null),
                    teamMemberRepository.countByTeamId(t.getId()),
                    projectTeamRepository.countByTeamId(t.getId()),
                    null,
                    null,
                    t.getCreatedBy(),
                    t.getCreatedAt(),
                    t.getUpdatedAt());
        }).toList();
    }

    @Transactional(readOnly = true)
    public TeamResponse getTeam(Long teamId, AuthPrincipal actor) {
        Team team = findOrThrow(teamId);
        if (!actor.isAdmin()
                && !Objects.equals(team.getLeadId(), actor.userId())
                && !teamMemberRepository.existsByTeamIdAndUserId(teamId, actor.userId())) {
            throw new ApiException(HttpStatus.FORBIDDEN, "TEAM_ACCESS_DENIED", "You do not have access to this team");
        }
        List<TeamMember> members = teamMemberRepository.findByTeamIdOrderByJoinedAtAsc(teamId);
        Set<Long> userIds = members.stream().map(TeamMember::getUserId).collect(Collectors.toSet());
        if (team.getLeadId() != null) {
            userIds.add(team.getLeadId());
        }
        Map<Long, UserSummaryDto> users = fetchUsersSafe(userIds);
        List<TeamMemberResponse> memberDtos = members.stream()
                .map(m -> toMemberResponse(m, users.get(m.getUserId())))
                .toList();
        UserSummaryDto lead = team.getLeadId() != null ? users.get(team.getLeadId()) : null;

        List<AssignedProjectSummary> assignedProjects = loadAssignedProjects(teamId);

        return new TeamResponse(
                team.getId(),
                team.getName(),
                team.getDescription(),
                team.getLeadId(),
                lead != null ? lead.fullName() : (team.getLeadId() != null ? "User #" + team.getLeadId() : null),
                memberDtos.size(),
                assignedProjects.size(),
                memberDtos,
                assignedProjects,
                team.getCreatedBy(),
                team.getCreatedAt(),
                team.getUpdatedAt());
    }

    @Transactional
    public TeamResponse createTeam(CreateTeamRequest request, AuthPrincipal actor) {
        String cleanName = request.name().trim();
        if (teamRepository.existsByNameIgnoreCase(cleanName)) {
            throw new ApiException(HttpStatus.CONFLICT, "TEAM_NAME_EXISTS",
                    "A team named '" + cleanName + "' already exists");
        }

        if (request.leadId() != null) {
            UserSummaryDto lead = fetchUserOrThrow(request.leadId());
            if (!lead.active()) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "INACTIVE_USER", "Team lead account is deactivated");
            }
        }

        Team team = new Team();
        team.setName(cleanName);
        team.setDescription(trimToNull(request.description()));
        team.setLeadId(request.leadId());
        team.setCreatedBy(actor.userId());
        Team saved = teamRepository.save(team);

        if (request.memberIds() != null && !request.memberIds().isEmpty()) {
            Set<Long> uniqueIds = new LinkedHashSet<>(request.memberIds());
            for (Long uid : uniqueIds) {
                if (uid == null)
                    continue;
                UserSummaryDto u = fetchUserOrThrow(uid);
                if (!u.active())
                    continue;
                if (!teamMemberRepository.existsByTeamIdAndUserId(saved.getId(), uid)) {
                    TeamMember tm = new TeamMember();
                    tm.setTeam(saved);
                    tm.setUserId(uid);
                    tm.setTeamRole(Objects.equals(uid, request.leadId())
                            ? TeamMemberRole.TEAM_LEAD
                            : TeamMemberRole.DEVELOPER);
                    tm.setAddedBy(actor.userId());
                    teamMemberRepository.save(tm);
                }
            }
        }

        return getTeam(saved.getId(), actor);
    }

    @Transactional
    public TeamResponse updateTeam(Long teamId, UpdateTeamRequest request, AuthPrincipal actor) {
        Team team = findOrThrow(teamId);
        String cleanName = request.name().trim();
        if (!team.getName().equalsIgnoreCase(cleanName) && teamRepository.existsByNameIgnoreCase(cleanName)) {
            throw new ApiException(HttpStatus.CONFLICT, "TEAM_NAME_EXISTS",
                    "A team named '" + cleanName + "' already exists");
        }
        if (request.leadId() != null) {
            UserSummaryDto lead = fetchUserOrThrow(request.leadId());
            if (!lead.active()) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "INACTIVE_USER", "Team lead account is deactivated");
            }
        }

        team.setName(cleanName);
        team.setDescription(trimToNull(request.description()));
        team.setLeadId(request.leadId());
        teamRepository.save(team);
        return getTeam(teamId, actor);
    }

    @Transactional
    public void deleteTeam(Long teamId) {
        Team team = findOrThrow(teamId);
        teamRepository.delete(team);
    }

    @Transactional
    public TeamMemberResponse addMember(Long teamId, Long userId, TeamMemberRole requestedRole, AuthPrincipal actor) {
        Team team = findOrThrow(teamId);
        if (teamMemberRepository.existsByTeamIdAndUserId(teamId, userId)) {
            throw new ApiException(HttpStatus.CONFLICT, "DUPLICATE_TEAM_MEMBER", "This user is already in the team");
        }
        UserSummaryDto user = fetchUserOrThrow(userId);
        if (!user.active()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INACTIVE_USER", "Cannot add a deactivated user to a team");
        }
        TeamMemberRole role = requestedRole != null ? requestedRole : TeamMemberRole.DEVELOPER;
        TeamMember tm = new TeamMember();
        tm.setTeam(team);
        tm.setUserId(userId);
        tm.setTeamRole(role);
        tm.setAddedBy(actor.userId());
        TeamMember saved = teamMemberRepository.save(tm);
        return toMemberResponse(saved, user);
    }

    @Transactional
    public TeamMemberResponse updateMemberRole(Long teamId, Long userId, TeamMemberRole newRole) {
        findOrThrow(teamId);
        TeamMember member = teamMemberRepository.findByTeamIdAndUserId(teamId, userId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "MEMBER_NOT_FOUND",
                        "User is not a member of this team"));
        UserSummaryDto user = fetchUserOrThrow(userId);
        member.setTeamRole(newRole);
        TeamMember saved = teamMemberRepository.save(member);
        return toMemberResponse(saved, user);
    }

    @Transactional
    public void removeMember(Long teamId, Long userId) {
        findOrThrow(teamId);
        TeamMember member = teamMemberRepository.findByTeamIdAndUserId(teamId, userId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "MEMBER_NOT_FOUND",
                        "User is not a member of this team"));
        teamMemberRepository.delete(member);
    }

    @Transactional
    public Map<String, Integer> assignTeamToProject(Long teamId, Long projectId, AuthPrincipal actor) {
        Team team = findOrThrow(teamId);
        Project project = projectRepository.findById(projectId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "PROJECT_NOT_FOUND",
                        "Project not found with id: " + projectId));
        if (!projectTeamRepository.existsByProjectIdAndTeamId(projectId, teamId)) {
            ProjectTeam link = new ProjectTeam();
            link.setProjectId(projectId);
            link.setTeamId(teamId);
            link.setAssignedBy(actor.userId());
            projectTeamRepository.save(link);
        }
        if (project.getStatus() == ProjectStatus.PLANNED) {
            project.setStatus(ProjectStatus.ACTIVE);
            project.setUpdatedBy(actor.userId());
            projectRepository.save(project);
        }
        List<TeamMember> members = teamMemberRepository.findByTeamIdOrderByJoinedAtAsc(teamId);
        int added = 0;
        int skipped = 0;
        for (TeamMember tm : members) {
            if (projectMemberRepository.existsByProjectIdAndUserId(projectId, tm.getUserId())) {
                skipped++;
                continue;
            }
            boolean isLead = Objects.equals(tm.getUserId(), team.getLeadId())
                    || (tm.getTeamRole() != null && LEADERSHIP_ROLES.contains(tm.getTeamRole()));
            ProjectMemberRole role = isLead ? ProjectMemberRole.LEAD : ProjectMemberRole.MEMBER;
            projectService.addMember(projectId, new AddProjectMemberRequest(tm.getUserId(), role), actor);
            added++;
        }
        return Map.of("added", added, "skippedAlreadyMembers", skipped);
    }

    @Transactional
    public void unassignTeamFromProject(Long teamId, Long projectId) {
        findOrThrow(teamId);
        ProjectTeam link = projectTeamRepository.findByProjectIdAndTeamId(projectId, teamId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "PROJECT_TEAM_NOT_FOUND",
                        "This team is not assigned to the selected project"));
        projectTeamRepository.delete(link);
        projectTeamRepository.flush();
        if (projectTeamRepository.countByProjectId(projectId) == 0) {
            projectRepository.findById(projectId).ifPresent(project -> {
                if (project.getStatus() == ProjectStatus.ACTIVE && project.getActiveTasks() == 0) {
                    project.setStatus(ProjectStatus.PLANNED);
                    projectRepository.save(project);
                }
            });
        }
    }

    @Transactional(readOnly = true)
    public List<TeamResponse> getTeamsForProject(Long projectId, AuthPrincipal actor) {
        Project project = projectRepository.findById(projectId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "PROJECT_NOT_FOUND",
                        "Project not found with id: " + projectId));
        if (!actor.isAdmin()
                && !Objects.equals(project.getManagerId(), actor.userId())
                && !projectMemberRepository.existsByProjectIdAndUserId(projectId, actor.userId())) {
            throw new ApiException(HttpStatus.FORBIDDEN, "PROJECT_ACCESS_DENIED",
                    "You do not have access to this project");
        }
        List<ProjectTeam> links = projectTeamRepository.findByProjectIdOrderByAssignedAtDesc(projectId);
        if (links.isEmpty()) {
            return List.of();
        }
        List<Long> teamIds = links.stream().map(ProjectTeam::getTeamId).toList();
        Map<Long, Team> teamMap = teamRepository.findAllById(teamIds).stream()
                .collect(Collectors.toMap(Team::getId, Function.identity()));
        Set<Long> leadIds = teamMap.values().stream()
                .map(Team::getLeadId)
                .filter(Objects::nonNull)
                .collect(Collectors.toSet());
        Map<Long, UserSummaryDto> leads = fetchUsersSafe(leadIds);

        List<TeamResponse> result = new ArrayList<>();
        for (ProjectTeam link : links) {
            Team t = teamMap.get(link.getTeamId());
            if (t == null)
                continue;
            UserSummaryDto lead = t.getLeadId() != null ? leads.get(t.getLeadId()) : null;
            result.add(new TeamResponse(
                    t.getId(),
                    t.getName(),
                    t.getDescription(),
                    t.getLeadId(),
                    lead != null ? lead.fullName() : (t.getLeadId() != null ? "User #" + t.getLeadId() : null),
                    teamMemberRepository.countByTeamId(t.getId()),
                    projectTeamRepository.countByTeamId(t.getId()),
                    null,
                    null,
                    t.getCreatedBy(),
                    t.getCreatedAt(),
                    t.getUpdatedAt()));
        }
        return result;
    }

    private List<AssignedProjectSummary> loadAssignedProjects(Long teamId) {
        List<ProjectTeam> links = projectTeamRepository.findByTeamIdOrderByAssignedAtDesc(teamId);
        if (links.isEmpty()) {
            return List.of();
        }
        List<Long> projectIds = links.stream().map(ProjectTeam::getProjectId).toList();
        Map<Long, Project> projectMap = projectRepository.findAllById(projectIds).stream()
                .collect(Collectors.toMap(Project::getId, Function.identity()));
        List<AssignedProjectSummary> result = new ArrayList<>();
        for (ProjectTeam link : links) {
            Project p = projectMap.get(link.getProjectId());
            if (p == null)
                continue;
            result.add(new AssignedProjectSummary(
                    p.getId(),
                    p.getProjectCode(),
                    p.getName(),
                    p.getStatus().name(),
                    link.getAssignedAt()));
        }
        return result;
    }

    private Team findOrThrow(Long id) {
        return teamRepository.findById(id)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "TEAM_NOT_FOUND",
                        "Team not found with id: " + id));
    }

    private UserSummaryDto fetchUserOrThrow(Long userId) {
        try {
            return authServiceClient.getUserSummary(userId);
        } catch (FeignException.NotFound ex) {
            throw new ApiException(HttpStatus.NOT_FOUND, "USER_NOT_FOUND", "User not found with id: " + userId);
        }
    }

    private Map<Long, UserSummaryDto> fetchUsersSafe(Set<Long> userIds) {
        if (userIds == null || userIds.isEmpty())
            return Map.of();
        try {
            return authServiceClient.getUsersBatch(new BatchUserLookupRequest(new ArrayList<>(userIds))).stream()
                    .collect(Collectors.toMap(UserSummaryDto::id, Function.identity(), (a, b) -> a));
        } catch (Exception ex) {
            log.warn("Unable to enrich team users from Auth Service: {}", ex.getMessage());
            return Map.of();
        }
    }

    private TeamMemberResponse toMemberResponse(TeamMember m, UserSummaryDto u) {
        return new TeamMemberResponse(
                m.getId(),
                m.getTeam().getId(),
                m.getUserId(),
                u != null ? u.fullName() : "User #" + m.getUserId(),
                u != null ? u.email() : "unknown",
                u != null ? u.role() : "UNKNOWN",
                u != null ? u.jobTitle() : null,
                u != null && u.active(),
                m.getTeamRole(),
                m.getJoinedAt());
    }

    private String trimToNull(String value) {
        if (value == null)
            return null;
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }
}