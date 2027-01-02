package com.taskflow.task.repository;

import com.taskflow.task.entity.Task;
import com.taskflow.task.entity.TaskStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.Collection;
import java.util.List;

public interface TaskRepository extends JpaRepository<Task, Long>, JpaSpecificationExecutor<Task> {

    long countByProjectId(Long projectId);

    long countByProjectIdAndStatus(Long projectId, TaskStatus status);

    List<Task> findByParentTaskIdOrderByIdAsc(Long parentTaskId);

    long countByParentTaskId(Long parentTaskId);

    List<Task> findBySprintId(Long sprintId);

    @Query("SELECT COUNT(t) FROM Task t WHERE t.projectId = :projectId AND t.status <> com.taskflow.task.entity.TaskStatus.COMPLETED")
    long countActiveByProjectId(@Param("projectId") Long projectId);

    @Query("SELECT COUNT(t) FROM Task t WHERE t.projectId = :projectId AND t.status <> com.taskflow.task.entity.TaskStatus.COMPLETED AND t.dueDate < :today")
    long countOverdueByProjectId(@Param("projectId") Long projectId, @Param("today") LocalDate today);

    @Query("SELECT t FROM Task t WHERE t.status <> com.taskflow.task.entity.TaskStatus.COMPLETED AND t.dueDate < :today")
    List<Task> findCandidatesForOverdue(@Param("today") LocalDate today);

    @Query("SELECT t FROM Task t WHERE t.overdue = true AND (t.status = com.taskflow.task.entity.TaskStatus.COMPLETED OR t.dueDate >= :today)")
    List<Task> findStaleOverdueTasks(@Param("today") LocalDate today);

    List<Task> findByProjectIdIn(Collection<Long> projectIds);

    List<Task> findByAssigneeId(Long assigneeId);
}
