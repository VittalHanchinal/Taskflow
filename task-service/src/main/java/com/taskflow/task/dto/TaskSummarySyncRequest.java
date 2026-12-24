package com.taskflow.task.dto;

public record TaskSummarySyncRequest(int totalTasks, int activeTasks, int completedTasks) {}
