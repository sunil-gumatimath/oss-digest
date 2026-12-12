package com.ossdigest.controller;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.ossdigest.service.DigestDeliveryService;
import com.ossdigest.service.SummarizationService;
import com.ossdigest.model.RepoSummary;
import com.ossdigest.model.Subscription;
import com.ossdigest.model.User;
import com.ossdigest.repository.RepoSummaryRepository;
import com.ossdigest.repository.SubscriptionRepository;
import com.ossdigest.repository.UserRepository;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.util.List;

@RestController
@RequestMapping("/api/digests")
public class DigestController {

    private final SubscriptionRepository subscriptionRepository;
    private final RepoSummaryRepository repoSummaryRepository;
    private final UserRepository userRepository;
    private final SummarizationService summarizationService;
    private final DigestDeliveryService digestDeliveryService;
    private final ObjectMapper objectMapper;

    public DigestController(
            SubscriptionRepository subscriptionRepository,
            RepoSummaryRepository repoSummaryRepository,
            UserRepository userRepository,
            SummarizationService summarizationService,
            DigestDeliveryService digestDeliveryService,
            ObjectMapper objectMapper
    ) {
        this.subscriptionRepository = subscriptionRepository;
        this.repoSummaryRepository = repoSummaryRepository;
        this.userRepository = userRepository;
        this.summarizationService = summarizationService;
        this.digestDeliveryService = digestDeliveryService;
        this.objectMapper = objectMapper;
    }

    @GetMapping
    public List<DigestEntryResponse> listDigests(
            Authentication authentication,
            @RequestParam(required = false) String repo
    ) {
        Long userId = requireUserId(authentication);
        List<Long> repoIds = subscriptionRepository.findByUserIdOrderByCreatedAtDesc(userId)
                .stream()
                .map(Subscription::getRepository)
                .filter(r -> repo == null || repo.isBlank() || r.getFullName().equalsIgnoreCase(repo.trim()))
                .map(com.ossdigest.model.Repository::getId)
                .distinct()
                .toList();

        if (repoIds.isEmpty()) {
            return List.of();
        }

        return repoSummaryRepository.findByRepositoryIdInOrderByPeriodStartDesc(repoIds)
                .stream()
                .map(this::toResponse)
                .toList();
    }

    @PostMapping("/generate")
    public List<DigestEntryResponse> generateForUser(
            Authentication authentication,
            @RequestParam(required = false) RepoSummary.PeriodType periodType
    ) {
        Long userId = requireUserId(authentication);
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
                .map(s -> summarizationService.getOrGenerateForSubscription(
                        s, resolvedType, window.start(), window.end()))
                .flatMap(java.util.Optional::stream)
                .map(r -> new DigestEntryResponse(
                        r.id(),
                        r.repoFullName(),
                        r.periodType(),
                        r.periodStart(),
                        r.periodEnd(),
                        r.summaryMarkdown(),
                        r.highlights(),
                        r.createdAt()
                ))
                .toList();
    }

    @PostMapping("/send-test")
    public DigestDeliveryService.DeliveryResult sendTestDigest(Authentication authentication) {
        Long userId = requireUserId(authentication);
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "User not found"));

        RepoSummary.PeriodType resolvedType = "DAILY".equalsIgnoreCase(user.getDigestFrequency())
                ? RepoSummary.PeriodType.DAILY
                : RepoSummary.PeriodType.WEEKLY;
        var window = summarizationService.currentPeriodWindow(resolvedType);
        return digestDeliveryService.deliverToUser(user, resolvedType, window, true);
    }

    private Long requireUserId(Authentication authentication) {
        if (authentication == null || !(authentication.getPrincipal() instanceof Long userId)) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authentication required");
        }
        return userId;
    }

    private DigestEntryResponse toResponse(RepoSummary s) {
        List<SummarizationService.HighlightItem> highlights = List.of();
        if (s.getHighlightsJson() != null && !s.getHighlightsJson().isBlank()) {
            try {
                highlights = objectMapper.readValue(s.getHighlightsJson(), new TypeReference<>() {});
            } catch (Exception ignored) {
                highlights = List.of();
            }
        }
        return new DigestEntryResponse(
                s.getId(),
                s.getRepository().getFullName(),
                s.getPeriodType().name(),
                s.getPeriodStart(),
                s.getPeriodEnd(),
                s.getSummaryMarkdown(),
                highlights,
                s.getCreatedAt()
        );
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
