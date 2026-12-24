package com.taskflow.task.repository;

import com.taskflow.task.entity.OverdueNotification;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDate;

public interface OverdueNotificationRepository extends JpaRepository<OverdueNotification, Long> {
    boolean existsByTaskIdAndDueDate(Long taskId, LocalDate dueDate);
}
