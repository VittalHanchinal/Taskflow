package com.taskflow.task.controller;

import com.taskflow.task.dto.ApiResponse;
import com.taskflow.task.dto.DashboardStatsResponse;
import com.taskflow.task.dto.EmployeeWorkloadResponse;
import com.taskflow.task.security.AuthPrincipal;
import com.taskflow.task.service.AnalyticsService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/v1")
public class AnalyticsController {

    private final AnalyticsService analyticsService;

    public AnalyticsController(AnalyticsService analyticsService) {
        this.analyticsService = analyticsService;
    }

    @GetMapping("/workload")
    @PreAuthorize("@perm.has('WORKLOAD_VIEW_TEAM')")
    public ResponseEntity<ApiResponse<List<EmployeeWorkloadResponse>>> getWorkloads(
            @AuthenticationPrincipal AuthPrincipal actor) {
        return ResponseEntity.ok(ApiResponse.ok(analyticsService.getEmployeeWorkloads(actor)));
    }

    @GetMapping("/workload/me")
    @PreAuthorize("@perm.has('WORKLOAD_VIEW_SELF')")
    public ResponseEntity<ApiResponse<EmployeeWorkloadResponse>> getMyWorkload(
            @AuthenticationPrincipal AuthPrincipal actor) {
        return ResponseEntity.ok(ApiResponse.ok(analyticsService.getMyWorkload(actor)));
    }

    @GetMapping("/dashboard/stats")
    @PreAuthorize("@perm.has('TASK_VIEW')")
    public ResponseEntity<ApiResponse<DashboardStatsResponse>> getDashboardStats(
            @AuthenticationPrincipal AuthPrincipal actor) {
        return ResponseEntity.ok(ApiResponse.ok(analyticsService.getDashboardStats(actor)));
    }
}
