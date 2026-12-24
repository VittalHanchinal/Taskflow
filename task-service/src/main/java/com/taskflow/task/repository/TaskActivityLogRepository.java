package com.taskflow.task.repository;

import com.taskflow.task.entity.TaskActivityLog;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface TaskActivityLogRepository extends JpaRepository<TaskActivityLog, Long> {
    List<TaskActivityLog> findByTaskIdOrderByCreatedAtDesc(Long taskId);
}
