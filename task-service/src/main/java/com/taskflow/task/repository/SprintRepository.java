package com.taskflow.task.repository;

import com.taskflow.task.entity.Sprint;
import com.taskflow.task.entity.SprintStatus;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface SprintRepository extends JpaRepository<Sprint, Long> {

    List<Sprint> findByProjectIdOrderByStartDateDescIdDesc(Long projectId);

    boolean existsByProjectIdAndStatus(Long projectId, SprintStatus status);
}
