package com.taskflow.task.entity;

import jakarta.persistence.*;
import java.time.Instant;
import java.time.LocalDate;

@Entity
@Table(name = "overdue_notifications", uniqueConstraints = @UniqueConstraint(columnNames = {"task_id", "due_date"}))
public class OverdueNotification {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "task_id", nullable = false)
    private Task task;

    @Column(name = "assignee_id", nullable = false)
    private Long assigneeId;

    @Column(name = "project_id", nullable = false)
    private Long projectId;

    @Column(name = "due_date", nullable = false)
    private LocalDate dueDate;

    @Column(name = "notified_at", nullable = false, updatable = false)
    private Instant notifiedAt;

    @PrePersist
    protected void onCreate() {
        this.notifiedAt = Instant.now();
    }

    public Long getId() { return id; }
    public Task getTask() { return task; }
    public void setTask(Task task) { this.task = task; }
    public Long getAssigneeId() { return assigneeId; }
    public void setAssigneeId(Long assigneeId) { this.assigneeId = assigneeId; }
    public Long getProjectId() { return projectId; }
    public void setProjectId(Long projectId) { this.projectId = projectId; }
    public LocalDate getDueDate() { return dueDate; }
    public void setDueDate(LocalDate dueDate) { this.dueDate = dueDate; }
    public Instant getNotifiedAt() { return notifiedAt; }
}
