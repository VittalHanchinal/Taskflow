package com.taskflow.task.service;

import com.taskflow.task.dto.NotificationResponse;
import com.taskflow.task.entity.TaskNotification;
import com.taskflow.task.exception.ApiException;
import com.taskflow.task.repository.TaskNotificationRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Map;

@Service
public class NotificationService {

    private static final Logger log = LoggerFactory.getLogger(NotificationService.class);

    private final TaskNotificationRepository notificationRepository;

    public NotificationService(TaskNotificationRepository notificationRepository) {
        this.notificationRepository = notificationRepository;
    }

    public void notifySafe(Long userId, Long taskId, String type, String title, String message) {
        if (userId == null) {
            return;
        }
        try {
            TaskNotification n = new TaskNotification();
            n.setUserId(userId);
            n.setTaskId(taskId);
            n.setType(type);
            n.setTitle(title.length() > 180 ? title.substring(0, 177) + "..." : title);
            n.setMessage(message.length() > 500 ? message.substring(0, 497) + "..." : message);
            notificationRepository.save(n);
        } catch (Exception ex) {
            log.warn("Unable to persist notification ({}) for user {}: {}", type, userId, ex.getMessage());
        }
    }

    @Transactional(readOnly = true)
    public Map<String, Object> getMyInbox(Long userId) {
        List<NotificationResponse> items = notificationRepository.findTop20ByUserIdOrderByCreatedAtDesc(userId).stream()
                .map(n -> new NotificationResponse(
                        n.getId(), n.getTaskId(), n.getType(),
                        n.getTitle(), n.getMessage(), n.isRead(), n.getCreatedAt()))
                .toList();
        long unreadCount = notificationRepository.countByUserIdAndReadFalse(userId);
        return Map.of("items", items, "unreadCount", unreadCount);
    }

    @Transactional
    public void markRead(Long id, Long userId) {
        TaskNotification n = notificationRepository.findByIdAndUserId(id, userId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "NOTIFICATION_NOT_FOUND",
                        "Notification not found"));
        if (!n.isRead()) {
            n.setRead(true);
            notificationRepository.save(n);
        }
    }

    @Transactional
    public void markAllRead(Long userId) {
        notificationRepository.markAllReadForUser(userId);
    }
}
