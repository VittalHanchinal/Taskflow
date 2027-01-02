package com.taskflow.task.scheduler;

import com.taskflow.task.entity.OverdueNotification;
import com.taskflow.task.entity.Task;
import com.taskflow.task.entity.TaskActivityLog;
import com.taskflow.task.repository.OverdueNotificationRepository;
import com.taskflow.task.repository.TaskActivityLogRepository;
import com.taskflow.task.repository.TaskRepository;
import com.taskflow.task.service.NotificationService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

@Component
public class OverdueTaskScheduler {

    private static final Logger log = LoggerFactory.getLogger(OverdueTaskScheduler.class);
    private static final long SYSTEM_ACTOR_ID = 0L;

    private final boolean enabled;
    private final TaskRepository taskRepository;
    private final OverdueNotificationRepository notificationRepository;
    private final TaskActivityLogRepository activityRepository;
    private final NotificationService notificationService;

    public OverdueTaskScheduler(
            @Value("${taskflow.scheduler.overdue.enabled:true}") boolean enabled,
            TaskRepository taskRepository,
            OverdueNotificationRepository notificationRepository,
            TaskActivityLogRepository activityRepository,
            NotificationService notificationService) {
        this.enabled = enabled;
        this.taskRepository = taskRepository;
        this.notificationRepository = notificationRepository;
        this.activityRepository = activityRepository;
        this.notificationService = notificationService;
    }

    @Scheduled(cron = "${taskflow.scheduler.overdue.cron:0 */5 * * * *}")
    @Transactional
    public void scheduledDetection() {
        if (!enabled) {
            return;
        }
        detectAndNotifyOverdueTasks();
    }

    @Transactional
    public int detectAndNotifyOverdueTasks() {
        LocalDate today = LocalDate.now();
        Instant now = Instant.now();

        // Clear any stale overdue flags on completed or rescheduled tasks
        List<Task> staleTasks = taskRepository.findStaleOverdueTasks(today);
        for (Task task : staleTasks) {
            task.setOverdue(false);
            task.setOverdueDetectedAt(null);
            taskRepository.save(task);
        }

        // Flag newly overdue non-completed tasks and avoid duplicate notifications per (task, dueDate)
        List<Task> candidates = taskRepository.findCandidatesForOverdue(today);
        int newlyNotified = 0;

        for (Task task : candidates) {
            if (!task.isOverdue()) {
                task.setOverdue(true);
                task.setOverdueDetectedAt(now);
                taskRepository.save(task);
            }

            if (task.getAssigneeId() != null && !notificationRepository.existsByTaskIdAndDueDate(task.getId(), task.getDueDate())) {
                OverdueNotification notification = new OverdueNotification();
                notification.setTask(task);
                notification.setAssigneeId(task.getAssigneeId());
                notification.setProjectId(task.getProjectId());
                notification.setDueDate(task.getDueDate());
                notificationRepository.save(notification);

                TaskActivityLog logEntry = new TaskActivityLog();
                logEntry.setTask(task);
                logEntry.setActivityType("OVERDUE_DETECTED");
                logEntry.setFieldName("isOverdue");
                logEntry.setOldValue("false");
                logEntry.setNewValue("true");
                logEntry.setComment("Automatically flagged overdue (due date: " + task.getDueDate() + ")");
                logEntry.setPerformedBy(SYSTEM_ACTOR_ID);
                activityRepository.save(logEntry);
                notificationService.notifySafe(
                        task.getAssigneeId(), task.getId(), "OVERDUE",
                        "Task overdue: " + task.getTaskKey(),
                        "\"" + task.getTitle() + "\" was due on " + task.getDueDate() + ".");

                newlyNotified++;
            }
        }

        if (newlyNotified > 0 || !staleTasks.isEmpty()) {
            log.info("Overdue detection run: {} newly notified, {} cleared stale flags", newlyNotified, staleTasks.size());
        }
        return newlyNotified;
    }
}
