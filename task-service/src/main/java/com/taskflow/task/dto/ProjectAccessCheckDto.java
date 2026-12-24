package com.taskflow.task.dto;

import java.util.List;

public record ProjectAccessCheckDto(
        Long projectId,
        String projectCode,
        String projectName,
        String status,
        Long managerId,
        List<Long> memberIds
) {
    public boolean isMemberOrManager(Long userId) {
        return managerId.equals(userId) || (memberIds != null && memberIds.contains(userId));
    }

    public boolean isMember(Long userId) {
        return memberIds != null && memberIds.contains(userId);
    }
}
