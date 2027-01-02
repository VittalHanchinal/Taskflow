package com.taskflow.auth.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Service;

@Service
public class EmailService {

    private static final Logger log = LoggerFactory.getLogger(EmailService.class);

    private final ObjectProvider<JavaMailSender> mailSenderProvider;
    private final boolean mailEnabled;
    private final String mailHost;
    private final String fromAddress;

    public EmailService(
            ObjectProvider<JavaMailSender> mailSenderProvider,
            @Value("${taskflow.mail.enabled:false}") boolean mailEnabled,
            @Value("${spring.mail.host:}") String mailHost,
            @Value("${taskflow.mail.from:no-reply@taskflow.local}") String fromAddress) {
        this.mailSenderProvider = mailSenderProvider;
        this.mailEnabled = mailEnabled;
        this.mailHost = mailHost;
        this.fromAddress = fromAddress;
    }

    public boolean isSmtpConfigured() {
        return mailEnabled && mailHost != null && !mailHost.isBlank() && mailSenderProvider.getIfAvailable() != null;
    }

    public void sendActivationEmail(String to, String fullName, String activationLink) {
        String subject = "Welcome to TaskFlow — Activate your account";
        String body = "Hello " + fullName + ",\n\n"
                + "Your TaskFlow account has been created.\n"
                + "Click the link below to set your password and activate your account (valid for 24 hours):\n\n"
                + activationLink + "\n\n"
                + "If you were not expecting this invitation, you can safely ignore this email.\n\n"
                + "— TaskFlow Team";
        send(to, subject, body, "ACCOUNT ACTIVATION", activationLink);
    }

    public void sendPasswordResetEmail(String to, String fullName, String resetLink) {
        String subject = "TaskFlow — Reset your password";
        String body = "Hello " + fullName + ",\n\n"
                + "We received a request to reset your TaskFlow password.\n"
                + "Click the link below to set a new password (valid for 30 minutes):\n\n"
                + resetLink + "\n\n"
                + "If you did not request a password reset, you can safely ignore this email.\n\n"
                + "— TaskFlow Team";
        send(to, subject, body, "PASSWORD RESET", resetLink);
    }

    private void send(String to, String subject, String body, String logLabel, String link) {
        if (!isSmtpConfigured()) {
            log.info("\n================ TASKFLOW {} LINK ================\n"
                    + "To:   {}\n"
                    + "Link: {}\n"
                    + "(Configure MAIL_ENABLED=true and MAIL_HOST/USERNAME/PASSWORD in .env to send real emails)\n"
                    + "===================================================================",
                    logLabel, to, link);
            return;
        }

        try {
            JavaMailSender sender = mailSenderProvider.getIfAvailable();
            SimpleMailMessage msg = new SimpleMailMessage();
            msg.setFrom(fromAddress);
            msg.setTo(to);
            msg.setSubject(subject);
            msg.setText(body);
            sender.send(msg);
            log.info("Sent {} email to {}", logLabel, to);
        } catch (Exception ex) {
            log.error("Failed to send {} email to {}: {}", logLabel, to, ex.getMessage());
            log.info("Fallback {} link for {}: {}", logLabel, to, link);
        }
    }
}
