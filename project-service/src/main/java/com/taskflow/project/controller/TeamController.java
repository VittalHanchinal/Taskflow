package com.taskflow.project.controller;

import com.taskflow.project.dto.*;
import com.taskflow.project.security.AuthPrincipal;
import com.taskflow.project.service.TeamService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/teams")
public class TeamController {

    private final TeamService teamService;

    public TeamController(TeamService teamService) {
        this.teamService = teamService;
    }

    @GetMapping
    @PreAuthorize("@perm.has('TEAM_VIEW')")
    public ResponseEntity<ApiResponse<List<TeamResponse>>> listTeams(
            @RequestParam(required = false) String search,
            @AuthenticationPrincipal AuthPrincipal actor) {
        return ResponseEntity.ok(ApiResponse.ok(teamService.listTeams(search, actor)));
    }

    @GetMapping("/{id}")
    @PreAuthorize("@perm.has('TEAM_VIEW')")
    public ResponseEntity<ApiResponse<TeamResponse>> getTeam(
            @PathVariable Long id,
            @AuthenticationPrincipal AuthPrincipal actor) {
        return ResponseEntity.ok(ApiResponse.ok(teamService.getTeam(id, actor)));
    }

    @PostMapping
    @PreAuthorize("@perm.has('TEAM_CREATE')")
    public ResponseEntity<ApiResponse<TeamResponse>> createTeam(
            @Valid @RequestBody CreateTeamRequest request,
            @AuthenticationPrincipal AuthPrincipal actor) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok("Team created successfully", teamService.createTeam(request, actor)));
    }

    @PutMapping("/{id}")
    @PreAuthorize("@perm.has('TEAM_EDIT')")
    public ResponseEntity<ApiResponse<TeamResponse>> updateTeam(
            @PathVariable Long id,
            @Valid @RequestBody UpdateTeamRequest request,
            @AuthenticationPrincipal AuthPrincipal actor) {
        return ResponseEntity
                .ok(ApiResponse.ok("Team updated successfully", teamService.updateTeam(id, request, actor)));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("@perm.has('TEAM_DELETE')")
    public ResponseEntity<ApiResponse<Void>> deleteTeam(@PathVariable Long id) {
        teamService.deleteTeam(id);
        return ResponseEntity.ok(ApiResponse.ok("Team deleted successfully", null));
    }

    @PostMapping("/{id}/members")
    @PreAuthorize("@perm.has('TEAM_EDIT')")
    public ResponseEntity<ApiResponse<TeamMemberResponse>> addMember(
            @PathVariable Long id,
            @Valid @RequestBody AddTeamMemberRequest request,
            @AuthenticationPrincipal AuthPrincipal actor) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok(
                        "Member added to team",
                        teamService.addMember(id, request.userId(), request.teamRole(), actor)));
    }

    @PatchMapping("/{id}/members/{userId}/role")
    @PreAuthorize("@perm.has('TEAM_EDIT')")
    public ResponseEntity<ApiResponse<TeamMemberResponse>> updateMemberRole(
            @PathVariable Long id,
            @PathVariable Long userId,
            @Valid @RequestBody UpdateTeamMemberRoleRequest request) {
        return ResponseEntity.ok(ApiResponse.ok(
                "Team member role updated",
                teamService.updateMemberRole(id, userId, request.teamRole())));
    }

    @DeleteMapping("/{id}/members/{userId}")
    @PreAuthorize("@perm.has('TEAM_EDIT')")
    public ResponseEntity<ApiResponse<Void>> removeMember(
            @PathVariable Long id,
            @PathVariable Long userId) {
        teamService.removeMember(id, userId);
        return ResponseEntity.ok(ApiResponse.ok("Member removed from team", null));
    }

    @GetMapping("/by-project/{projectId}")
    @PreAuthorize("@perm.has('TEAM_VIEW')")
    public ResponseEntity<ApiResponse<List<TeamResponse>>> getTeamsForProject(
            @PathVariable Long projectId,
            @AuthenticationPrincipal AuthPrincipal actor) {
        return ResponseEntity.ok(ApiResponse.ok(teamService.getTeamsForProject(projectId, actor)));
    }

    @PostMapping("/{id}/assign-project/{projectId}")
    @PreAuthorize("@perm.has('TEAM_ASSIGN_PROJECT')")
    public ResponseEntity<ApiResponse<Map<String, Integer>>> assignTeamToProject(
            @PathVariable Long id,
            @PathVariable Long projectId,
            @AuthenticationPrincipal AuthPrincipal actor) {
        return ResponseEntity.ok(ApiResponse.ok(
                "Team assigned to project",
                teamService.assignTeamToProject(id, projectId, actor)));
    }

    @DeleteMapping("/{id}/assign-project/{projectId}")
    @PreAuthorize("@perm.has('TEAM_ASSIGN_PROJECT')")
    public ResponseEntity<ApiResponse<Void>> unassignTeamFromProject(
            @PathVariable Long id,
            @PathVariable Long projectId) {
        teamService.unassignTeamFromProject(id, projectId);
        return ResponseEntity.ok(ApiResponse.ok("Team removed from project", null));
    }
}