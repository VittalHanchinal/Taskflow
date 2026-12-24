package com.taskflow.auth.controller;

import com.taskflow.auth.dto.BatchUserLookupRequest;
import com.taskflow.auth.dto.UserSummaryResponse;
import com.taskflow.auth.dto.UserTokenStateResponse;
import com.taskflow.auth.service.UserService;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/**
 * Internal-only endpoints consumed via OpenFeign by Project Service and Task Service.
 * Blocked from public traffic by the API Gateway and protected by InternalKeyFilter.
 */
@RestController
@RequestMapping("/internal/users")
public class InternalUserController {

    private final UserService userService;

    public InternalUserController(UserService userService) {
        this.userService = userService;
    }

    @GetMapping("/{id}/summary")
    public UserSummaryResponse getSummary(@PathVariable Long id) {
        return userService.getSummary(id);
    }

    @PostMapping("/batch")
    public List<UserSummaryResponse> getBatch(@Valid @RequestBody BatchUserLookupRequest request) {
        return userService.getSummariesBatch(request.userIds());
    }

    @GetMapping("/{id}/token-state")
    public UserTokenStateResponse getTokenState(@PathVariable Long id) {
        return userService.getTokenState(id);
    }
}
