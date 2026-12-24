package com.taskflow.auth.config;

import com.taskflow.auth.entity.Role;
import com.taskflow.auth.entity.User;
import com.taskflow.auth.repository.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Safely creates an initial ADMIN account when ADMIN_BOOTSTRAP_ENABLED=true and no admin exists yet.
 * Credentials are strictly read from environment variables; nothing is hardcoded.
 */
@Component
public class BootstrapAdminRunner implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(BootstrapAdminRunner.class);

    private final BootstrapAdminProperties props;
    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;

    public BootstrapAdminRunner(BootstrapAdminProperties props,
                                UserRepository userRepository,
                                PasswordEncoder passwordEncoder) {
        this.props = props;
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        if (!props.enabled()) {
            return;
        }
        if (userRepository.existsByRole(Role.ADMIN)) {
            return;
        }
        if (props.email() == null || props.email().isBlank()
                || props.password() == null || props.password().length() < 8) {
            log.warn("Bootstrap admin enabled, but ADMIN_EMAIL or ADMIN_PASSWORD (min 8 chars) is missing.");
            return;
        }

        String normalizedEmail = props.email().trim().toLowerCase();
        if (userRepository.existsByEmailIgnoreCase(normalizedEmail)) {
            log.warn("Bootstrap admin skipped because email {} already exists.", normalizedEmail);
            return;
        }

        User admin = new User();
        admin.setFirstName(props.firstName() == null || props.firstName().isBlank() ? "System" : props.firstName().trim());
        admin.setLastName(props.lastName() == null || props.lastName().isBlank() ? "Administrator" : props.lastName().trim());
        admin.setEmail(normalizedEmail);
        admin.setPasswordHash(passwordEncoder.encode(props.password()));
        admin.setRole(Role.ADMIN);
        admin.setJobTitle("System Administrator");
        admin.setActive(true);
        userRepository.save(admin);

        log.info("Bootstrapped initial ADMIN account: {}", normalizedEmail);
    }
}
