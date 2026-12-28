package com.taskflow.project.client;

import com.taskflow.project.dto.BatchUserLookupRequest;
import com.taskflow.project.dto.UserAccessDto;
import com.taskflow.project.dto.UserSummaryDto;
import com.taskflow.project.dto.UserTokenStateDto;
import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@FeignClient(name = "auth-service", url = "${taskflow.services.auth-url}", configuration = com.taskflow.project.config.FeignConfig.class)
public interface AuthServiceClient {
    @GetMapping("/internal/users/{id}/access")
    UserAccessDto getUserAccess(@PathVariable("id") Long id);

    @GetMapping("/internal/users/{id}/summary")
    UserSummaryDto getUserSummary(@PathVariable("id") Long id);

    @PostMapping("/internal/users/batch")
    List<UserSummaryDto> getUsersBatch(@RequestBody BatchUserLookupRequest request);

    @GetMapping("/internal/users/{id}/token-state")
    UserTokenStateDto getTokenState(@PathVariable("id") Long id);
}
