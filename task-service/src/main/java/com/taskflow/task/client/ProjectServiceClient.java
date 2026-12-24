package com.taskflow.task.client;

import com.taskflow.task.config.FeignConfig;
import com.taskflow.task.dto.ProjectAccessCheckDto;
import com.taskflow.task.dto.TaskSummarySyncRequest;
import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@FeignClient(
        name = "project-service",
        url = "${taskflow.services.project-url}",
        configuration = FeignConfig.class
)
public interface ProjectServiceClient {

    @GetMapping("/internal/projects/{id}/access-check")
    ProjectAccessCheckDto getProjectAccessCheck(@PathVariable("id") Long id);

    @GetMapping("/internal/projects/accessible")
    List<Long> getAccessibleProjectIds(@RequestParam("userId") Long userId, @RequestParam("role") String role);

    @PostMapping("/internal/projects/{id}/task-summary")
    void syncTaskSummary(@PathVariable("id") Long id, @RequestBody TaskSummarySyncRequest request);
}
