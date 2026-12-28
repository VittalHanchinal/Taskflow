package com.taskflow.task.repository;

import com.taskflow.task.entity.Task;
import com.taskflow.task.entity.TaskPriority;
import com.taskflow.task.entity.TaskStatus;
import jakarta.persistence.criteria.Predicate;
import org.springframework.data.jpa.domain.Specification;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;

public final class TaskSpecifications {

    private TaskSpecifications() {}

    public static Specification<Task> filterTasks(
            Collection<Long> allowedProjectIds,
            Long projectId,
            Long assigneeId,
            Long visibleToUserId,
            TaskStatus status,
            TaskPriority priority,
            LocalDate dueFrom,
            LocalDate dueTo,
            Boolean overdueOnly,
            String search
    ) {
        return (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();

            if (allowedProjectIds != null) {
                if (allowedProjectIds.isEmpty()) {
                    return cb.disjunction();
                }
                predicates.add(root.get("projectId").in(allowedProjectIds));
            }
            if (projectId != null) {
                predicates.add(cb.equal(root.get("projectId"), projectId));
            }
            if (visibleToUserId != null) {
                // Employees see their own tasks, tasks they review, OR unassigned pool tasks in accessible projects
                predicates.add(cb.or(
                        cb.equal(root.get("assigneeId"), visibleToUserId),
                        cb.equal(root.get("reviewerId"), visibleToUserId),
                        cb.isNull(root.get("assigneeId"))
                ));
            } else if (assigneeId != null) {
                predicates.add(cb.equal(root.get("assigneeId"), assigneeId));
            }
            if (status != null) {
                predicates.add(cb.equal(root.get("status"), status));
            }
            if (priority != null) {
                predicates.add(cb.equal(root.get("priority"), priority));
            }
            if (dueFrom != null) {
                predicates.add(cb.greaterThanOrEqualTo(root.get("dueDate"), dueFrom));
            }
            if (dueTo != null) {
                predicates.add(cb.lessThanOrEqualTo(root.get("dueDate"), dueTo));
            }
            if (Boolean.TRUE.equals(overdueOnly)) {
                predicates.add(cb.notEqual(root.get("status"), TaskStatus.COMPLETED));
                predicates.add(cb.lessThan(root.get("dueDate"), LocalDate.now()));
            }
            if (search != null && !search.isBlank()) {
                String pattern = "%" + search.trim().toLowerCase() + "%";
                predicates.add(cb.or(
                        cb.like(cb.lower(root.get("title")), pattern),
                        cb.like(cb.lower(root.get("taskKey")), pattern),
                        cb.like(cb.lower(cb.coalesce(root.get("description"), "")), pattern)
                ));
            }

            return cb.and(predicates.toArray(new Predicate[0]));
        };
    }
}
