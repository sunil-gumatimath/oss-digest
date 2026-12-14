package com.ossdigest.controller;

import com.ossdigest.model.Repository;
import com.ossdigest.model.Subscription;
import com.ossdigest.model.User;
import com.ossdigest.service.GitHubClient;
import com.ossdigest.repository.RepositoryRepository;
import com.ossdigest.repository.SubscriptionRepository;
import com.ossdigest.repository.SubscriptionSummaryRepository;
import com.ossdigest.repository.UserRepository;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.util.List;

@RestController
@RequestMapping("/api/subscriptions")
public class SubscriptionController {

    private final SubscriptionRepository subscriptionRepository;
    private final SubscriptionSummaryRepository subscriptionSummaryRepository;
    private final RepositoryRepository repositoryRepository;
    private final UserRepository userRepository;
    private final GitHubClient gitHubClient;

    public SubscriptionController(
            SubscriptionRepository subscriptionRepository,
            SubscriptionSummaryRepository subscriptionSummaryRepository,
            RepositoryRepository repositoryRepository,
            UserRepository userRepository,
            GitHubClient gitHubClient
    ) {
        this.subscriptionRepository = subscriptionRepository;
        this.subscriptionSummaryRepository = subscriptionSummaryRepository;
        this.repositoryRepository = repositoryRepository;
        this.userRepository = userRepository;
        this.gitHubClient = gitHubClient;
    }

    @GetMapping
    public List<SubscriptionResponse> list(Authentication authentication) {
        Long userId = requireUserId(authentication);
        return subscriptionRepository.findByUserIdOrderByCreatedAtDesc(userId)
                .stream()
                .map(SubscriptionResponse::from)
                .toList();
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    public SubscriptionResponse create(
            Authentication authentication,
            @Valid @RequestBody CreateSubscriptionRequest request
    ) {
        Long userId = requireUserId(authentication);
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "User not found"));

        String normalized = request.repo().trim();
        String[] parts = normalized.split("/");
        if (parts.length != 2 || parts[0].isBlank() || parts[1].isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Repository must be in owner/name format");
        }

        GitHubClient.RepoInfo repoInfo = gitHubClient.validatePublicRepo(
                parts[0],
                parts[1],
                user.getGithubAccessToken()
        );

        Repository repository = repositoryRepository.findByFullNameIgnoreCase(repoInfo.fullName())
                .orElseGet(() -> {
                    Repository r = new Repository();
                    r.setOwner(repoInfo.owner());
                    r.setName(repoInfo.name());
                    r.setFullName(repoInfo.fullName());
                    return repositoryRepository.save(r);
                });

        if (subscriptionRepository.findByUserIdAndRepositoryId(user.getId(), repository.getId()).isPresent()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Already following " + repository.getFullName());
        }

        Subscription sub = new Subscription();
        sub.setUser(user);
        sub.setRepository(repository);
        sub = subscriptionRepository.save(sub);

        return SubscriptionResponse.from(sub);
    }

    @PatchMapping("/{id}")
    @Transactional
    public SubscriptionResponse update(
            Authentication authentication,
            @PathVariable Long id,
            @RequestBody UpdateSubscriptionRequest request
    ) {
        Long userId = requireUserId(authentication);
        Subscription sub = subscriptionRepository.findByIdAndUserId(id, userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Subscription not found"));

        boolean filterChanged = request.includeReleases() != null
                || request.includePrs() != null
                || request.includeIssues() != null
                || request.includeSecurity() != null
                || request.topicFilter() != null;

        if (request.includeReleases() != null) sub.setIncludeReleases(request.includeReleases());
        if (request.includePrs() != null) sub.setIncludePrs(request.includePrs());
        if (request.includeIssues() != null) sub.setIncludeIssues(request.includeIssues());
        if (request.includeSecurity() != null) sub.setIncludeSecurity(request.includeSecurity());
        if (request.isPaused() != null) sub.setPaused(request.isPaused());
        if (request.topicFilter() != null) {
            String trimmed = request.topicFilter().trim();
            sub.setTopicFilter(trimmed.isEmpty() ? null : trimmed);
        }

        sub = subscriptionRepository.save(sub);
        if (filterChanged) {
            subscriptionSummaryRepository.deleteBySubscriptionId(sub.getId());
        }
        return SubscriptionResponse.from(sub);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    public void delete(Authentication authentication, @PathVariable Long id) {
        Long userId = requireUserId(authentication);
        Subscription sub = subscriptionRepository.findByIdAndUserId(id, userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Subscription not found"));
        subscriptionSummaryRepository.deleteBySubscriptionId(sub.getId());
        subscriptionRepository.delete(sub);
    }

    private Long requireUserId(Authentication authentication) {
        if (authentication == null || !(authentication.getPrincipal() instanceof Long userId)) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authentication required");
        }
        return userId;
    }

    public record CreateSubscriptionRequest(@NotBlank String repo) {
    }

    public record UpdateSubscriptionRequest(
            Boolean includeReleases,
            Boolean includePrs,
            Boolean includeIssues,
            Boolean includeSecurity,
            Boolean isPaused,
            String topicFilter
    ) {
    }

    public record SubscriptionResponse(
            Long id,
            String fullName,
            String owner,
            String name,
            boolean includeReleases,
            boolean includePrs,
            boolean includeIssues,
            boolean includeSecurity,
            boolean isPaused,
            String topicFilter,
            Instant lastSyncedAt,
            Instant createdAt
    ) {
        public static SubscriptionResponse from(Subscription s) {
            return new SubscriptionResponse(
                    s.getId(),
                    s.getRepository().getFullName(),
                    s.getRepository().getOwner(),
                    s.getRepository().getName(),
                    s.isIncludeReleases(),
                    s.isIncludePrs(),
                    s.isIncludeIssues(),
                    s.isIncludeSecurity(),
                    s.isPaused(),
                    s.getTopicFilter(),
                    s.getRepository().getLastSyncedAt(),
                    s.getCreatedAt()
            );
        }
    }
}
