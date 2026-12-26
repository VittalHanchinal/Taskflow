package com.taskflow.project.service;

import com.taskflow.project.client.AuthServiceClient;
import com.taskflow.project.dto.*;
import com.taskflow.project.entity.ProjectMemberRole;
import com.taskflow.project.entity.Team;
import com.taskflow.project.entity.TeamMember;
import com.taskflow.project.exception.ApiException;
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

    private final TeamRepository teamRepository;
    private final TeamMemberRepository teamMemberRepository;
    private final ProjectService projectService;
    private final AuthServiceClient authServiceClient;

    public TeamService(TeamRepository teamRepository,
                       TeamMemberRepository teamMemberRepository,
                       ProjectService projectService,
                       AuthServiceClient authServiceClient) {
        this.teamRepository = teamRepository;
        this.teamMemberRepository = teamMemberRepository;
        this.projectService = projectService;
        this.authServiceClient = authServiceClient;
    }

    @Transactional(readOnly = true)
    public List<TeamResponse> listTeams(String search, AuthPrincipal actor) {
        boolean isAdminOrPm = actor.isAdmin() || actor.isProjectManager();
        List<Team> teams = teamRepository.findAccessibleTeams(
                actor.userId(), isAdminOrPm, search == null ? null : search.trim()
        );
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
                    null,
                    t.getCreatedBy(),
                    t.getCreatedAt(),
                    t.getUpdatedAt()
            );
        }).toList();
    }

    @Transactional(readOnly = true)
    public TeamResponse getTeam(Long teamId, AuthPrincipal actor) {
        Team team = findOrThrow(teamId);
        if (!actor.isAdmin() && !actor.isProjectManager()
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

        return new TeamResponse(
                team.getId(),
                team.getName(),
                team.getDescription(),
                team.getLeadId(),
                lead != null ? lead.fullName() : (team.getLeadId() != null ? "User #" + team.getLeadId() : null),
                memberDtos.size(),
                memberDtos,
                team.getCreatedBy(),
                team.getCreatedAt(),
                team.getUpdatedAt()
        );
    }

    @Transactional
    public TeamResponse createTeam(CreateTeamRequest request, AuthPrincipal actor) {
        String cleanName = request.name().trim();
        if (teamRepository.existsByNameIgnoreCase(cleanName)) {
            throw new ApiException(HttpStatus.CONFLICT, "TEAM_NAME_EXISTS", "A team named '" + cleanName + "' already exists");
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

        // Add initial members (deduplicated)
        if (request.memberIds() != null && !request.memberIds().isEmpty()) {
            Set<Long> uniqueIds = new LinkedHashSet<>(request.memberIds());
            for (Long uid : uniqueIds) {
                if (uid == null) continue;
                UserSummaryDto u = fetchUserOrThrow(uid);
                if (!u.active()) continue;
                if (!teamMemberRepository.existsByTeamIdAndUserId(saved.getId(), uid)) {
                    TeamMember tm = new TeamMember();
                    tm.setTeam(saved);
                    tm.setUserId(uid);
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
            throw new ApiException(HttpStatus.CONFLICT, "TEAM_NAME_EXISTS", "A team named '" + cleanName + "' already exists");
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
    public TeamMemberResponse addMember(Long teamId, Long userId, AuthPrincipal actor) {
        Team team = findOrThrow(teamId);
        if (teamMemberRepository.existsByTeamIdAndUserId(teamId, userId)) {
            throw new ApiException(HttpStatus.CONFLICT, "DUPLICATE_TEAM_MEMBER", "This user is already in the team");
        }
        UserSummaryDto user = fetchUserOrThrow(userId);
        if (!user.active()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INACTIVE_USER", "Cannot add a deactivated user to a team");
        }
        TeamMember tm = new TeamMember();
        tm.setTeam(team);
        tm.setUserId(userId);
        tm.setAddedBy(actor.userId());
        TeamMember saved = teamMemberRepository.save(tm);
        return toMemberResponse(saved, user);
    }

    @Transactional
    public void removeMember(Long teamId, Long userId) {
        findOrThrow(teamId);
        TeamMember member = teamMemberRepository.findByTeamIdAndUserId(teamId, userId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "MEMBER_NOT_FOUND", "User is not a member of this team"));
        teamMemberRepository.delete(member);
    }

    @Transactional
    public Map<String, Integer> assignTeamToProject(Long teamId, Long projectId, AuthPrincipal actor) {
        Team team = findOrThrow(teamId);
        List<TeamMember> members = teamMemberRepository.findByTeamIdOrderByJoinedAtAsc(teamId);
        int added = 0;
        int skipped = 0;
        for (TeamMember tm : members) {
            try {
                ProjectMemberRole role = Objects.equals(tm.getUserId(), team.getLeadId())
                        ? ProjectMemberRole.LEAD
                        : ProjectMemberRole.MEMBER;
                projectService.addMember(projectId, new AddProjectMemberRequest(tm.getUserId(), role), actor);
                added++;
            } catch (ApiException ex) {
                if ("DUPLICATE_MEMBER".equals(ex.getErrorCode())) {
                    skipped++;
                } else {
                    throw ex;
                }
            }
        }
        return Map.of("added", added, "skippedAlreadyMembers", skipped);
    }

    private Team findOrThrow(Long id) {
        return teamRepository.findById(id)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "TEAM_NOT_FOUND", "Team not found with id: " + id));
    }

    private UserSummaryDto fetchUserOrThrow(Long userId) {
        try {
            return authServiceClient.getUserSummary(userId);
        } catch (FeignException.NotFound ex) {
            throw new ApiException(HttpStatus.NOT_FOUND, "USER_NOT_FOUND", "User not found with id: " + userId);
        }
    }

    private Map<Long, UserSummaryDto> fetchUsersSafe(Set<Long> userIds) {
        if (userIds == null || userIds.isEmpty()) return Map.of();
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
                m.getJoinedAt()
        );
    }

    private String trimToNull(String value) {
        if (value == null) return null;
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }
}
