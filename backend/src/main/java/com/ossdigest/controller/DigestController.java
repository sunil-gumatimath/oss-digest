package com.ossdigest.controller;

import com.ossdigest.model.RepoSummary;
import com.ossdigest.model.Subscription;
import com.ossdigest.model.SubscriptionSummary;
import com.ossdigest.model.User;
import com.ossdigest.repository.RepoSummaryRepository;
import com.ossdigest.repository.SubscriptionRepository;
import com.ossdigest.repository.SubscriptionSummaryRepository;
import com.ossdigest.repository.UserRepository;
import com.ossdigest.service.DigestDeliveryService;
import com.ossdigest.service.RequestRateLimiter;
import com.ossdigest.service.SummarizationService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.core.JacksonException;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.ObjectMapper;

import java.time.Duration;
import java.time.Instant;
import java.util.*;

@RestController
@RequestMapping("/api/digests")
public class DigestController {

    private static final Logger log = LoggerFactory.getLogger(DigestController.class);

    private final SubscriptionRepository subscriptionRepository;
    private final SubscriptionSummaryRepository subscriptionSummaryRepository;
    private final RepoSummaryRepository repoSummaryRepository;
    private final UserRepository userRepository;
    private final SummarizationService summarizationService;
    private final DigestDeliveryService digestDeliveryService;
    private final RequestRateLimiter rateLimiter;
    private final ObjectMapper objectMapper;

    public DigestController(
            SubscriptionRepository subscriptionRepository,
            SubscriptionSummaryRepository subscriptionSummaryRepository,
            RepoSummaryRepository repoSummaryRepository,
            UserRepository userRepository,
            SummarizationService summarizationService,
            DigestDeliveryService digestDeliveryService,
            RequestRateLimiter rateLimiter,
            ObjectMapper objectMapper
    ) {
        this.subscriptionRepository = subscriptionRepository;
        this.subscriptionSummaryRepository = subscriptionSummaryRepository;
        this.repoSummaryRepository = repoSummaryRepository;
        this.userRepository = userRepository;
        this.summarizationService = summarizationService;
        this.digestDeliveryService = digestDeliveryService;
        this.rateLimiter = rateLimiter;
        this.objectMapper = objectMapper;
    }

    @GetMapping
    public List<DigestEntryResponse> listDigests(
            Authentication authentication,
            @RequestParam(required = false) String repo
    ) {
        Long userId = requireUserId(authentication);
        List<Subscription> subs = subscriptionRepository.findByUserIdOrderByCreatedAtDesc(userId)
                .stream()
                .filter(s -> repo == null || repo.isBlank()
                        || s.getRepository().getFullName().equalsIgnoreCase(repo.trim()))
                .toList();

        if (subs.isEmpty()) {
            return List.of();
        }

        List<Long> subIds = subs.stream().map(Subscription::getId).toList();
        Map<String, DigestEntryResponse> byKey = new LinkedHashMap<>();

        for (SubscriptionSummary custom : subscriptionSummaryRepository.findBySubscriptionIdInOrderByPeriodStartDesc(subIds)) {
            DigestEntryResponse entry = toResponse(custom);
            byKey.putIfAbsent(entryKey(entry), entry);
        }

        List<Subscription> unfilteredSubs = subs.stream()
                .filter(s -> s.getTopicFilter() == null || s.getTopicFilter().isBlank())
                .toList();

        if (!unfilteredSubs.isEmpty()) {
            Map<Long, Subscription> subByRepoId = new LinkedHashMap<>();
            for (Subscription s : unfilteredSubs) {
                subByRepoId.putIfAbsent(s.getRepository().getId(), s);
            }
            List<RepoSummary> sharedSummaries = repoSummaryRepository
                    .findByRepositoryIdInOrderByPeriodStartDesc(subByRepoId.keySet());
            for (RepoSummary shared : sharedSummaries) {
                Subscription sub = subByRepoId.get(shared.getRepository().getId());
                if (sub == null) continue;
                DigestEntryResponse entry = toFilteredResponse(shared, sub);
                if (entry == null) continue;
                byKey.putIfAbsent(entryKey(entry), entry);
            }
        }

        return byKey.values().stream()
                .sorted(Comparator.comparing(DigestEntryResponse::periodStart).reversed()
                        .thenComparing(DigestEntryResponse::createdAt, Comparator.nullsLast(Comparator.reverseOrder())))
                .toList();
    }

    @PostMapping("/generate")
    @Transactional
    public List<DigestEntryResponse> generateForUser(
            Authentication authentication,
            @RequestParam(required = false) RepoSummary.PeriodType periodType,
            @RequestParam(required = false) String repo
    ) {
        Long userId = requireUserId(authentication);
        rateLimiter.checkLimit("digest-gen:" + userId, 5, Duration.ofMinutes(1),
                "Too many digest generation requests. Please wait a minute.");
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "User not found"));

        RepoSummary.PeriodType resolvedType = periodType != null
                ? periodType
                : ("DAILY".equalsIgnoreCase(user.getDigestFrequency())
                ? RepoSummary.PeriodType.DAILY
                : RepoSummary.PeriodType.WEEKLY);

        var window = summarizationService.currentPeriodWindow(resolvedType);

        return subscriptionRepository.findByUserIdOrderByCreatedAtDesc(userId)
                .stream()
                .filter(s -> !s.isPaused())
                .filter(s -> repo == null || repo.isBlank()
                        || s.getRepository().getFullName().equalsIgnoreCase(repo.trim()))
                .map(s -> generateAndPersistIfCustom(s, resolvedType, window.start(), window.end()))
                .flatMap(Optional::stream)
                .toList();
    }

    @PostMapping("/send-test")
    public DigestDeliveryService.DeliveryResult sendTestDigest(Authentication authentication) {
        Long userId = requireUserId(authentication);
        rateLimiter.checkLimit("digest-test:" + userId, 3, Duration.ofMinutes(1),
                "Too many test digest requests. Please wait a minute.");
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "User not found"));

        RepoSummary.PeriodType resolvedType = "DAILY".equalsIgnoreCase(user.getDigestFrequency())
                ? RepoSummary.PeriodType.DAILY
                : RepoSummary.PeriodType.WEEKLY;
        var window = summarizationService.currentPeriodWindow(resolvedType);
        return digestDeliveryService.deliverToUser(user, resolvedType, window, true);
    }

    private Optional<DigestEntryResponse> generateAndPersistIfCustom(
            Subscription sub,
            RepoSummary.PeriodType periodType,
            Instant periodStart,
            Instant periodEnd
    ) {
        var resultOpt = summarizationService.getOrGenerateForSubscription(sub, periodType, periodStart, periodEnd);
        if (resultOpt.isEmpty()) {
            return Optional.empty();
        }
        var result = resultOpt.get();

        if (result.backedByShared()) {
            return Optional.of(new DigestEntryResponse(
                    result.id(),
                    result.repoFullName(),
                    result.periodType(),
                    result.periodStart(),
                    result.periodEnd(),
                    result.summaryMarkdown(),
                    result.highlights(),
                    result.createdAt()
            ));
        }

        SubscriptionSummary saved = subscriptionSummaryRepository
                .findBySubscriptionIdAndPeriodTypeAndPeriodStart(sub.getId(), periodType, periodStart)
                .orElseGet(SubscriptionSummary::new);
        saved.setSubscription(sub);
        saved.setPeriodType(periodType);
        saved.setPeriodStart(periodStart);
        saved.setPeriodEnd(periodEnd);
        saved.setSummaryMarkdown(result.summaryMarkdown());
        saved.setHighlightsJson(toJson(result.highlights()));
        saved = subscriptionSummaryRepository.save(saved);
        return Optional.of(toResponse(saved));
    }

    private DigestEntryResponse toResponse(SubscriptionSummary s) {
        return new DigestEntryResponse(
                s.getId(),
                s.getSubscription().getRepository().getFullName(),
                s.getPeriodType().name(),
                s.getPeriodStart(),
                s.getPeriodEnd(),
                s.getSummaryMarkdown(),
                parseHighlights(s.getHighlightsJson()),
                s.getCreatedAt()
        );
    }

    private DigestEntryResponse toFilteredResponse(RepoSummary s, Subscription sub) {
        List<SummarizationService.HighlightItem> allHighlights = parseHighlights(s.getHighlightsJson());
        List<SummarizationService.HighlightItem> filtered = allHighlights.stream()
                .filter(h -> isCategoryEnabled(sub, h.eventType()))
                .toList();
        if (!allHighlights.isEmpty() && filtered.isEmpty()) {
            return null;
        }
        String summaryMarkdown = filtered.size() == allHighlights.size()
                ? s.getSummaryMarkdown()
                : buildFilteredMarkdown(s.getRepository().getFullName(), filtered);
        return new DigestEntryResponse(
                s.getId(),
                s.getRepository().getFullName(),
                s.getPeriodType().name(),
                s.getPeriodStart(),
                s.getPeriodEnd(),
                summaryMarkdown,
                filtered,
                s.getCreatedAt()
        );
    }

    private String buildFilteredMarkdown(String repoFullName, List<SummarizationService.HighlightItem> highlights) {
        StringBuilder sb = new StringBuilder();
        for (var h : highlights) {
            String safeTitle = h.title() == null ? "" : h.title()
                    .replace("[", "\\[")
                    .replace("]", "\\]");
            String safeUrl = h.url() == null ? "" : h.url().replace("(", "%28").replace(")", "%29");
            sb.append("- **[").append(h.eventType()).append("]** ")
                    .append("[").append(safeTitle).append("](").append(safeUrl).append(")\n");
        }
        sb.append("\nView repository on GitHub: https://github.com/").append(repoFullName);
        return sb.toString();
    }

    private List<SummarizationService.HighlightItem> parseHighlights(String json) {
        if (json == null || json.isBlank()) {
            return List.of();
        }
        try {
            return objectMapper.readValue(json, new TypeReference<>() {});
        } catch (Exception e) {
            log.warn("Failed to parse highlights JSON: {}", e.getClass().getSimpleName());
            return List.of();
        }
    }

    private String toJson(List<SummarizationService.HighlightItem> highlights) {
        try {
            return objectMapper.writeValueAsString(highlights);
        } catch (JacksonException e) {
            log.warn("Failed to serialize highlights JSON: {}", e.getClass().getSimpleName());
            return "[]";
        }
    }

    private boolean isCategoryEnabled(Subscription sub, String eventType) {
        if (eventType == null) return false;
        return switch (eventType) {
            case "RELEASE" -> sub.isIncludeReleases();
            case "PR" -> sub.isIncludePrs();
            case "ISSUE" -> sub.isIncludeIssues();
            case "SECURITY" -> sub.isIncludeSecurity();
            default -> false;
        };
    }

    private String entryKey(DigestEntryResponse entry) {
        return entry.repoFullName().toLowerCase(Locale.ROOT) + "|" + entry.periodType() + "|" + entry.periodStart();
    }

    private Long requireUserId(Authentication authentication) {
        if (authentication == null || !(authentication.getPrincipal() instanceof Long userId)) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authentication required");
        }
        return userId;
    }

    public record DigestEntryResponse(
            Long id,
            String repoFullName,
            String periodType,
            Instant periodStart,
            Instant periodEnd,
            String summaryMarkdown,
            List<SummarizationService.HighlightItem> highlights,
            Instant createdAt
    ) {
    }
}
