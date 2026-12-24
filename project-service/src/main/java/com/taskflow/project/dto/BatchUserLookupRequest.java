package com.taskflow.project.dto;

import java.util.List;

public record BatchUserLookupRequest(List<Long> userIds) {}
