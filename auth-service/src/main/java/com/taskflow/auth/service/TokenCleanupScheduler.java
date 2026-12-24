package com.taskflow.auth.service;

import com.taskflow.auth.repository.RefreshTokenRepository;
import com.taskflow.auth.repository.RevokedAccessTokenRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;

@Component
public class TokenCleanupScheduler {

    private static final Logger log = LoggerFactory.getLogger(TokenCleanupScheduler.class);

    private final RefreshTokenRepository refreshTokenRepository;
    private final RevokedAccessTokenRepository revokedAccessTokenRepository;

    public TokenCleanupScheduler(RefreshTokenRepository refreshTokenRepository,
                                 RevokedAccessTokenRepository revokedAccessTokenRepository) {
        this.refreshTokenRepository = refreshTokenRepository;
        this.revokedAccessTokenRepository = revokedAccessTokenRepository;
    }

    @Scheduled(cron = "${taskflow.scheduler.token-cleanup.cron:0 0 3 * * *}")
    @Transactional
    public void purgeExpiredTokens() {
        Instant now = Instant.now();
        int deletedRefresh = refreshTokenRepository.deleteExpiredBefore(now);
        int deletedRevoked = revokedAccessTokenRepository.deleteExpiredBefore(now);
        if (deletedRefresh > 0 || deletedRevoked > 0) {
            log.info("Token cleanup removed {} expired refresh tokens and {} expired revoked access tokens",
                    deletedRefresh, deletedRevoked);
        }
    }
}
