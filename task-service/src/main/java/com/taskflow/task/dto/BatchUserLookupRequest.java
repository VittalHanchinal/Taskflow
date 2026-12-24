package com.taskflow.task.dto;

import java.util.List;

public record BatchUserLookupRequest(List<Long> userIds) {}
