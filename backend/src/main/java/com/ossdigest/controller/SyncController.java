package com.ossdigest.controller;

import com.ossdigest.model.RepoEvent;
import com.ossdigest.model.Subscription;
import com.ossdigest.repository.RepoEventRepository;
import com.ossdigest.repository.SubscriptionRepository;
import com.ossdigest.service.EventFilterService;
import com.ossdigest.service.GitHubSyncService;
import com.ossdigest.service.RequestRateLimiter;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.time.Duration;
import java.time.Instant;
import java.util.List;

@RestController
@RequestMapping("/api")
public class SyncController {

    private final GitHubSyncService syncService;
    private final SubscriptionRepository subscriptionRepository;
    private final RepoEventRepository repoEventRepository;
    private final EventFilterService eventFilterService;
    private final RequestRateLimiter rateLimiter;

    public SyncController(
            GitHubSyncService syncService,
            SubscriptionRepository subscriptionRepository,
            RepoEventRepository repoEventRepository,
            EventFilterService eventFilterService,
            RequestRateLimiter rateLimiter
    ) {
        this.syncService = syncService;
        this.subscriptionRepository = subscriptionRepository;
        this.repoEventRepository = repoEventRepository;
        this.eventFilterService = eventFilterService;
        this.rateLimiter = rateLimiter;
    }

    @PostMapping("/sync/trigger")
    public GitHubSyncService.SyncSummary triggerSync(Authentication authentication) {
        Long userId = requireUserId(authentication);
        rateLimiter.checkLimit("sync:user:" + userId, 1, Duration.ofSeconds(60),
                "Sync was triggered recently. Please wait a minute before trying again.");
        rateLimiter.checkLimit("sync:global", 1, Duration.ofSeconds(30),
                "A repository sync ran very recently. Please try again shortly.");
        return syncService.syncAllRepositories();
    }

    @GetMapping("/subscriptions/{id}/events")
    public List<RepoEventResponse> listEventsForSubscription(
            Authentication authentication,
            @PathVariable Long id
    ) {
        Long userId = requireUserId(authentication);
        Subscription sub = subscriptionRepository.findByIdAndUserId(id, userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Subscription not found"));

        return repoEventRepository.findByRepositoryIdOrderByPublishedAtDesc(sub.getRepository().getId())
                .stream()
                .filter(e -> switch (e.getEventType()) {
                    case RELEASE -> sub.isIncludeReleases();
                    case PR -> sub.isIncludePrs();
                    case ISSUE -> sub.isIncludeIssues();
                    case SECURITY -> sub.isIncludeSecurity();
                })
                .filter(eventFilterService::isSignal)
                .limit(100)
                .map(RepoEventResponse::from)
                .toList();
    }

    private Long requireUserId(Authentication authentication) {
        if (authentication == null || !(authentication.getPrincipal() instanceof Long userId)) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authentication required");
        }
        return userId;
    }

    public record RepoEventResponse(
            Long id,
            String eventType,
            String externalId,
            String title,
            String url,
            Instant publishedAt
    ) {
        public static RepoEventResponse from(RepoEvent e) {
            return new RepoEventResponse(
                    e.getId(),
                    e.getEventType().name(),
                    e.getExternalId(),
                    e.getTitle(),
                    e.getUrl(),
                    e.getPublishedAt()
            );
        }
    }
}
