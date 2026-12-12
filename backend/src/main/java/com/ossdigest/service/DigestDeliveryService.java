package com.ossdigest.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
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

import java.time.DayOfWeek;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.ArrayList;
import java.util.List;

@Service
public class DigestDeliveryService {

    private static final Logger log = LoggerFactory.getLogger(DigestDeliveryService.class);

    private final UserRepository userRepository;
    private final SubscriptionRepository subscriptionRepository;
    private final DigestDeliveryRepository deliveryRepository;
    private final SummarizationService summarizationService;
    private final EmailDeliveryService emailDeliveryService;
    private final TelegramDeliveryService telegramDeliveryService;
    private final JwtService jwtService;
    private final ObjectMapper objectMapper;
    private final String frontendUrl;

    public DigestDeliveryService(
            UserRepository userRepository,
            SubscriptionRepository subscriptionRepository,
            DigestDeliveryRepository deliveryRepository,
            SummarizationService summarizationService,
            EmailDeliveryService emailDeliveryService,
            TelegramDeliveryService telegramDeliveryService,
            JwtService jwtService,
            ObjectMapper objectMapper,
            @Value("${app.frontend-url:http://localhost:5173}") String frontendUrl
    ) {
        this.userRepository = userRepository;
        this.subscriptionRepository = subscriptionRepository;
        this.deliveryRepository = deliveryRepository;
        this.summarizationService = summarizationService;
        this.emailDeliveryService = emailDeliveryService;
        this.telegramDeliveryService = telegramDeliveryService;
        this.jwtService = jwtService;
        this.objectMapper = objectMapper;
        this.frontendUrl = frontendUrl;
    }

    public void deliverDueDigests() {
        Instant now = Instant.now();
        for (User user : userRepository.findAll()) {
            ZoneId zone = parseZone(user.getTimezone());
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
            var window = summarizationService.currentPeriodWindow(periodType);
            deliverToUser(user, periodType, window, false);
        }
    }

    public DeliveryResult deliverToUser(
            User user,
            RepoSummary.PeriodType periodType,
            SummarizationService.PeriodWindow window,
            boolean forceTest
    ) {
        List<Subscription> activeSubs = subscriptionRepository.findByUserIdOrderByCreatedAtDesc(user.getId())
                .stream()
                .filter(s -> !s.isPaused())
                .toList();

        List<EmailDeliveryService.RepoDigestSection> sections = new ArrayList<>();
        for (Subscription sub : activeSubs) {
            var summaryOpt = summarizationService.getOrGenerateForSubscription(
                    sub, periodType, window.start(), window.end());
            if (summaryOpt.isEmpty()) continue;

            List<SummarizationService.HighlightItem> highlights = summaryOpt.get().highlights();
            if (highlights.isEmpty()) continue;

            String actionToken = jwtService.generateSubscriptionActionToken(user.getId(), sub.getId());
            String pauseUrl = frontendUrl + "/api/actions/pause?token=" + actionToken;
            String unsubUrl = frontendUrl + "/api/actions/unsubscribe?token=" + actionToken;
            sections.add(new EmailDeliveryService.RepoDigestSection(
                    sub.getRepository().getFullName(),
                    highlights,
                    pauseUrl,
                    unsubUrl
            ));
        }

        if (sections.isEmpty()) {
            if (!forceTest) {
                recordDeliveryIfMissing(user, DigestDelivery.Channel.EMAIL, window, DigestDelivery.Status.SKIPPED, null);
            }
            return new DeliveryResult(false, false, "No qualifying activity to send");
        }

        boolean emailSent = false;
        boolean telegramSent = false;

        if (user.getEmail() != null && !user.getEmail().isBlank() && emailDeliveryService.isConfigured()) {
            if (forceTest || !deliveryRepository.existsByUserIdAndChannelAndPeriodStart(
                    user.getId(), DigestDelivery.Channel.EMAIL, window.start())) {
                try {
                    emailDeliveryService.sendDigest(user.getEmail(), user.getUsername(), sections);
                    emailSent = true;
                    if (!forceTest) {
                        recordDelivery(user, DigestDelivery.Channel.EMAIL, window, DigestDelivery.Status.SENT, null);
                    }
                } catch (Exception e) {
                    log.warn("Email delivery failed for user {}: {}", user.getUsername(), e.getMessage());
                    if (!forceTest) {
                        recordDelivery(user, DigestDelivery.Channel.EMAIL, window, DigestDelivery.Status.FAILED, e.getMessage());
                    }
                }
            }
        }

        if (user.getTelegramChatId() != null && !user.getTelegramChatId().isBlank() && telegramDeliveryService.isConfigured()) {
            if (forceTest || !deliveryRepository.existsByUserIdAndChannelAndPeriodStart(
                    user.getId(), DigestDelivery.Channel.TELEGRAM, window.start())) {
                try {
                    telegramDeliveryService.sendDigest(user.getTelegramChatId(), sections);
                    telegramSent = true;
                    if (!forceTest) {
                        recordDelivery(user, DigestDelivery.Channel.TELEGRAM, window, DigestDelivery.Status.SENT, null);
                    }
                } catch (Exception e) {
                    log.warn("Telegram delivery failed for user {}: {}", user.getUsername(), e.getMessage());
                    if (!forceTest) {
                        recordDelivery(user, DigestDelivery.Channel.TELEGRAM, window, DigestDelivery.Status.FAILED, e.getMessage());
                    }
                }
            }
        }

        return new DeliveryResult(emailSent, telegramSent,
                (emailSent || telegramSent) ? "Digest delivered" : "No delivery channel configured or already sent");
    }

    private void recordDeliveryIfMissing(
            User user,
            DigestDelivery.Channel channel,
            SummarizationService.PeriodWindow window,
            DigestDelivery.Status status,
            String error
    ) {
        if (!deliveryRepository.existsByUserIdAndChannelAndPeriodStart(user.getId(), channel, window.start())) {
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

    private List<SummarizationService.HighlightItem> parseHighlights(String json) {
        if (json == null || json.isBlank()) return List.of();
        try {
            return objectMapper.readValue(json, new TypeReference<>() {});
        } catch (Exception e) {
            return List.of();
        }
    }

    private ZoneId parseZone(String tz) {
        try {
            return ZoneId.of(tz != null ? tz : "UTC");
        } catch (Exception e) {
            return ZoneId.of("UTC");
        }
    }

    public record DeliveryResult(boolean emailSent, boolean telegramSent, String message) {
    }
}
