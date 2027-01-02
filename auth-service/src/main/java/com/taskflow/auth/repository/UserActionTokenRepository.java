package com.taskflow.auth.repository;

import com.taskflow.auth.entity.ActionTokenPurpose;
import com.taskflow.auth.entity.UserActionToken;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.Collection;
import java.util.Optional;
import java.util.Set;

public interface UserActionTokenRepository extends JpaRepository<UserActionToken, Long> {

    Optional<UserActionToken> findByTokenHashAndPurpose(String tokenHash, ActionTokenPurpose purpose);

    @Modifying
    @Query("DELETE FROM UserActionToken t WHERE t.user.id = :userId AND t.purpose = :purpose AND t.usedAt IS NULL")
    int deleteUnusedByUserIdAndPurpose(@Param("userId") Long userId, @Param("purpose") ActionTokenPurpose purpose);

    @Query("SELECT DISTINCT t.user.id FROM UserActionToken t WHERE t.user.id IN :userIds AND t.purpose = :purpose AND t.usedAt IS NULL")
    Set<Long> findUserIdsWithUnusedToken(@Param("userIds") Collection<Long> userIds, @Param("purpose") ActionTokenPurpose purpose);

    @Query("SELECT COUNT(t) > 0 FROM UserActionToken t WHERE t.user.id = :userId AND t.purpose = :purpose AND t.usedAt IS NULL")
    boolean existsUnusedByUserIdAndPurpose(@Param("userId") Long userId, @Param("purpose") ActionTokenPurpose purpose);

    @Modifying
    @Query("DELETE FROM UserActionToken t WHERE t.expiresAt < :cutoff")
    int deleteExpiredBefore(@Param("cutoff") Instant cutoff);
}
