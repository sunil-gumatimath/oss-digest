package com.ossdigest.service;

import com.ossdigest.model.DigestDelivery;
import com.ossdigest.model.RepoSummary;
import com.ossdigest.model.Subscription;
import com.ossdigest.model.User;
import com.ossdigest.repository.DigestDeliveryRepository;
import com.ossdigest.repository.SubscriptionRepository;
import com.ossdigest.repository.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClientResponseException;

import java.time.DayOfWeek;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.ArrayList;
import java.util.EnumSet;
import java.util.List;
import java.util.Set;

@Service
public class DigestDeliveryService {

    private static final Logger log = LoggerFactory.getLogger(DigestDeliveryService.class);
    private static final Set<DigestDelivery.Status> TERMINAL_STATUSES =
            EnumSet.of(DigestDelivery.Status.SENT, DigestDelivery.Status.SKIPPED);

    private final UserRepository userRepository;
    private final SubscriptionRepository subscriptionRepository;
    private final DigestDeliveryRepository deliveryRepository;
    private final SummarizationService summarizationService;
    private final EmailDeliveryService emailDeliveryService;
    private final TelegramDeliveryService telegramDeliveryService;
    private final JwtService jwtService;
    private final String frontendUrl;

    public DigestDeliveryService(
            UserRepository userRepository,
            SubscriptionRepository subscriptionRepository,
            DigestDeliveryRepository deliveryRepository,
            SummarizationService summarizationService,
            EmailDeliveryService emailDeliveryService,
            TelegramDeliveryService telegramDeliveryService,
            JwtService jwtService,
            @Value("${app.frontend-url:http://localhost:5173}") String frontendUrl
    ) {
        this.userRepository = userRepository;
        this.subscriptionRepository = subscriptionRepository;
        this.deliveryRepository = deliveryRepository;
        this.summarizationService = summarizationService;
        this.emailDeliveryService = emailDeliveryService;
        this.telegramDeliveryService = telegramDeliveryService;
        this.jwtService = jwtService;
        this.frontendUrl = frontendUrl != null ? frontendUrl.replaceAll("/+$", "") : "";
    }

    public DeliveryRunSummary deliverDueDigests() {
        Instant now = Instant.now();
        int usersChecked = 0;
        int emailsSent = 0;
        int telegramSent = 0;
        int failures = 0;
        for (User user : userRepository.findAll()) {
            try {
                ZoneId zone = parseZone(user.getId(), user.getTimezone());
                ZonedDateTime localNow = now.atZone(zone);
                if (localNow.getHour() != user.getPreferredHour()) {
                    continue;
                }
                RepoSummary.PeriodType periodType = "DAILY".equalsIgnoreCase(user.getDigestFrequency())
                        ? RepoSummary.PeriodType.DAILY
                        : RepoSummary.PeriodType.WEEKLY;
                if (periodType == RepoSummary.PeriodType.WEEKLY && localNow.getDayOfWeek() != DayOfWeek.MONDAY) {
                    continue;
                }
                usersChecked++;
                var window = summarizationService.previousCompletedPeriodWindow(periodType, zone);
                var result = deliverToUser(user, periodType, window, false);
                if (result.emailSent()) emailsSent++;
                if (result.telegramSent()) telegramSent++;
                if (result.message().contains("failed")) failures++;
            } catch (Exception e) {
                failures++;
                log.warn("Digest delivery failed for userId={}: {}", user.getId(), e.getClass().getSimpleName());
            }
        }
        return new DeliveryRunSummary(usersChecked, emailsSent, telegramSent, failures);
    }

    public DeliveryResult deliverToUser(
            User user,
            RepoSummary.PeriodType periodType,
            SummarizationService.PeriodWindow window,
            boolean forceTest
    ) {
        boolean emailConfigured = user.getEmail() != null && !user.getEmail().isBlank() && emailDeliveryService.isConfigured();
        boolean telegramConfigured = user.getTelegramChatId() != null && !user.getTelegramChatId().isBlank() && telegramDeliveryService.isConfigured();
        boolean emailEligible = emailConfigured && (forceTest || !deliveryRepository.existsByUserIdAndChannelAndPeriodStartAndStatusIn(
                user.getId(), DigestDelivery.Channel.EMAIL, window.start(), TERMINAL_STATUSES));
        boolean telegramEligible = telegramConfigured && (forceTest || !deliveryRepository.existsByUserIdAndChannelAndPeriodStartAndStatusIn(
                user.getId(), DigestDelivery.Channel.TELEGRAM, window.start(), TERMINAL_STATUSES));

        if (!emailEligible && !telegramEligible) {
            return new DeliveryResult(false, false, "No delivery channel configured or already sent");
        }

        List<Subscription> activeSubs = subscriptionRepository.findByUserIdOrderByCreatedAtDesc(user.getId())
                .stream()
                .filter(s -> !s.isPaused())
                .toList();

        List<EmailDeliveryService.RepoDigestSection> sections = new ArrayList<>();
        for (Subscription sub : activeSubs) {
            var summaryOpt = summarizationService.getOrGenerateForSubscription(
                    sub, periodType, window.start(), window.end());
            if (summaryOpt.isEmpty()) continue;

            var summary = summaryOpt.get();
            List<SummarizationService.HighlightItem> highlights = summary.highlights();
            String summaryMarkdown = summary.summaryMarkdown() != null ? summary.summaryMarkdown() : "";
            if (highlights.isEmpty() && summaryMarkdown.isBlank()) continue;

            String pauseToken = jwtService.generateSubscriptionActionToken(user.getId(), sub.getId(), "pause");
            String unsubToken = jwtService.generateSubscriptionActionToken(user.getId(), sub.getId(), "unsubscribe");
            String pauseUrl = frontendUrl + "/api/actions/pause?token=" + pauseToken;
            String unsubUrl = frontendUrl + "/api/actions/unsubscribe?token=" + unsubToken;
            sections.add(new EmailDeliveryService.RepoDigestSection(
                    sub.getRepository().getFullName(),
                    highlights,
                    pauseUrl,
                    unsubUrl,
                    summaryMarkdown
            ));
        }

        if (sections.isEmpty()) {
            if (!forceTest) {
                if (emailEligible) {
                    recordDeliveryIfNotTerminal(user, DigestDelivery.Channel.EMAIL, window, DigestDelivery.Status.SKIPPED, null);
                }
                if (telegramEligible) {
                    recordDeliveryIfNotTerminal(user, DigestDelivery.Channel.TELEGRAM, window, DigestDelivery.Status.SKIPPED, null);
                }
            }
            return new DeliveryResult(false, false, "No qualifying activity to send");
        }

        boolean emailSent = false;
        boolean telegramSent = false;
        boolean emailFailed = false;
        boolean telegramFailed = false;

        if (emailEligible) {
            try {
                emailDeliveryService.sendDigest(user.getEmail(), user.getUsername(), sections);
                emailSent = true;
                if (!forceTest) {
                    recordDelivery(user, DigestDelivery.Channel.EMAIL, window, DigestDelivery.Status.SENT, null);
                }
            } catch (RestClientResponseException e) {
                emailFailed = true;
                String err = "Email API HTTP " + e.getStatusCode().value();
                log.warn("Email delivery failed for userId={}: {}", user.getId(), err);
                if (!forceTest) {
                    recordDelivery(user, DigestDelivery.Channel.EMAIL, window, DigestDelivery.Status.FAILED, err);
                }
            } catch (Exception e) {
                emailFailed = true;
                String err = e.getClass().getSimpleName();
                log.warn("Email delivery failed for userId={}: {}", user.getId(), err);
                if (!forceTest) {
                    recordDelivery(user, DigestDelivery.Channel.EMAIL, window, DigestDelivery.Status.FAILED,
                            sanitizeError(err));
                }
            }
        }

        if (telegramEligible) {
            try {
                telegramDeliveryService.sendDigest(user.getTelegramChatId(), sections);
                telegramSent = true;
                if (!forceTest) {
                    recordDelivery(user, DigestDelivery.Channel.TELEGRAM, window, DigestDelivery.Status.SENT, null);
                }
            } catch (RestClientResponseException e) {
                telegramFailed = true;
                String err = "Telegram API HTTP " + e.getStatusCode().value();
                log.warn("Telegram delivery failed for userId={}: {}", user.getId(), err);
                if (!forceTest) {
                    recordDelivery(user, DigestDelivery.Channel.TELEGRAM, window, DigestDelivery.Status.FAILED, err);
                }
            } catch (Exception e) {
                telegramFailed = true;
                String err = e.getClass().getSimpleName();
                log.warn("Telegram delivery failed for userId={}: {}", user.getId(), err);
                if (!forceTest) {
                    recordDelivery(user, DigestDelivery.Channel.TELEGRAM, window, DigestDelivery.Status.FAILED,
                            sanitizeError(err));
                }
            }
        }

        String message;
        if (emailSent || telegramSent) {
            message = "Digest delivered";
        } else if (emailFailed || telegramFailed) {
            message = "Delivery failed for one or more channels";
        } else {
            message = "No delivery channel configured or already sent";
        }
        return new DeliveryResult(emailSent, telegramSent, message);
    }

    private void recordDeliveryIfNotTerminal(
            User user,
            DigestDelivery.Channel channel,
            SummarizationService.PeriodWindow window,
            DigestDelivery.Status status,
            String error
    ) {
        if (!deliveryRepository.existsByUserIdAndChannelAndPeriodStartAndStatusIn(
                user.getId(), channel, window.start(), TERMINAL_STATUSES)) {
            recordDelivery(user, channel, window, status, error);
        }
    }

    private void recordDelivery(
            User user,
            DigestDelivery.Channel channel,
            SummarizationService.PeriodWindow window,
            DigestDelivery.Status status,
            String error
    ) {
        DigestDelivery d = new DigestDelivery();
        d.setUser(user);
        d.setChannel(channel);
        d.setPeriodStart(window.start());
        d.setPeriodEnd(window.end());
        d.setStatus(status);
        d.setErrorMessage(error);
        deliveryRepository.save(d);
    }

    private String sanitizeError(String msg) {
        if (msg == null) return null;
        return msg.length() > 240 ? msg.substring(0, 240) : msg;
    }

    private ZoneId parseZone(Long userId, String tz) {
        try {
            return ZoneId.of(tz != null ? tz : "UTC");
        } catch (Exception e) {
            log.warn("Invalid timezone stored for userId={}, defaulting to UTC", userId);
            return ZoneId.of("UTC");
        }
    }

    public record DeliveryResult(boolean emailSent, boolean telegramSent, String message) {
    }

    public record DeliveryRunSummary(int usersChecked, int emailsSent, int telegramSent, int failures) {
    }
}
