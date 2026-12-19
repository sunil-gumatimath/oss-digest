package com.ossdigest.service;

import tools.jackson.core.JacksonException;
import tools.jackson.databind.ObjectMapper;
import com.ossdigest.model.RepoEvent;
import com.ossdigest.model.Repository;
import com.ossdigest.repository.RepoEventRepository;
import com.ossdigest.repository.RepositoryRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicReference;

@Service
public class GitHubSyncService {

    private static final Logger log = LoggerFactory.getLogger(GitHubSyncService.class);
    private static final int MIN_RATE_LIMIT_RESERVE = 5;
    private static final int ISSUE_COMMENT_THRESHOLD = 5;
    private static final int ISSUE_REACTION_THRESHOLD = 5;

    private final RepositoryRepository repositoryRepository;
    private final RepoEventRepository repoEventRepository;
    private final GitHubSyncClient syncClient;
    private final ObjectMapper objectMapper;
    private final TransactionTemplate transactionTemplate;
    private final TransactionTemplate requiresNewTransactionTemplate;
    private final AtomicReference<Instant> backoffUntil = new AtomicReference<>(Instant.EPOCH);
    private final AtomicBoolean syncInProgress = new AtomicBoolean(false);

    public GitHubSyncService(
            RepositoryRepository repositoryRepository,
            RepoEventRepository repoEventRepository,
            GitHubSyncClient syncClient,
            ObjectMapper objectMapper,
            TransactionTemplate transactionTemplate
    ) {
        this.repositoryRepository = repositoryRepository;
        this.repoEventRepository = repoEventRepository;
        this.syncClient = syncClient;
        this.objectMapper = objectMapper;
        this.transactionTemplate = transactionTemplate;
        var txManager = transactionTemplate.getTransactionManager();
        this.requiresNewTransactionTemplate = txManager != null
                ? new TransactionTemplate(txManager)
                : transactionTemplate;
        if (txManager != null) {
            this.requiresNewTransactionTemplate.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        }
    }

    public SyncSummary syncAllRepositories() {
        if (!syncInProgress.compareAndSet(false, true)) {
            log.info("Skipping GitHub sync because another sync run is already in progress");
            return new SyncSummary(0, 0, isBackedOff());
        }
        try {
            Instant now = Instant.now();
            Instant until = backoffUntil.get();
            if (now.isBefore(until)) {
                log.warn("Skipping GitHub sync due to rate-limit backoff until {}", until);
                return new SyncSummary(0, 0, true);
            }

            List<Repository> repos = repositoryRepository.findDistinctSubscribedRepositories();
            int processed = 0;
            int created = 0;
            boolean rateLimited = false;

            for (Repository repo : repos) {
                if (isBackedOff()) {
                    rateLimited = true;
                    break;
                }
                try {
                    created += syncRepository(repo);
                    processed++;
                } catch (Exception e) {
                    log.warn("Sync failed for repository {}: {}", repo.getFullName(), e.getMessage());
                }
                if (isBackedOff()) {
                    rateLimited = true;
                }
            }

            return new SyncSummary(processed, created, rateLimited);
        } finally {
            syncInProgress.set(false);
        }
    }

    public int syncRepository(Repository repo) {
        String owner = repo.getOwner();
        String name = repo.getName();

        var releasesRes = syncClient.fetchReleases(owner, name, repo.getEtagReleases());
        checkRateLimit(releasesRes);
        if (isBackedOff()) {
            return persistRepoSync(repo, releasesRes, null, null, null, false);
        }

        var prsRes = syncClient.fetchClosedPullRequests(owner, name, repo.getEtagPrs());
        checkRateLimit(prsRes);
        if (isBackedOff()) {
            return persistRepoSync(repo, releasesRes, prsRes, null, null, false);
        }

        var issuesRes = syncClient.fetchOpenIssues(owner, name, repo.getEtagIssues());
        checkRateLimit(issuesRes);
        if (isBackedOff()) {
            return persistRepoSync(repo, releasesRes, prsRes, issuesRes, null, false);
        }

        var secRes = syncClient.fetchSecurityAdvisories(owner, name, repo.getEtagSecurity());
        checkRateLimit(secRes);

        boolean allSucceeded = releasesRes.success() && prsRes.success() && issuesRes.success() && secRes.success() && !isBackedOff();
        return persistRepoSync(repo, releasesRes, prsRes, issuesRes, secRes, allSucceeded);
    }

    private int persistRepoSync(
            Repository repo,
            GitHubSyncClient.FetchResult<GitHubSyncClient.GitHubRelease> releasesRes,
            GitHubSyncClient.FetchResult<GitHubSyncClient.GitHubPullRequest> prsRes,
            GitHubSyncClient.FetchResult<GitHubSyncClient.GitHubIssue> issuesRes,
            GitHubSyncClient.FetchResult<GitHubSyncClient.GitHubSecurityAdvisory> secRes,
            boolean markSynced
    ) {
        Integer result = transactionTemplate.execute(status -> {
            int created = 0;

            if (releasesRes != null && releasesRes.success() && !releasesRes.notModified()) {
                repo.setEtagReleases(releasesRes.eTag());
                List<GitHubSyncClient.GitHubRelease> releases = releasesRes.items() != null ? releasesRes.items() : List.of();
                for (var release : releases) {
                    if (release.draft()) continue;
                    String extId = String.valueOf(release.id());
                    if (saveIfNew(repo, RepoEvent.EventType.RELEASE, extId,
                            nonBlank(release.name(), release.tagName()),
                            release.body(),
                            release.htmlUrl(),
                            List.of(release.prerelease() ? "prerelease" : "release"),
                            release.publishedAt() != null ? release.publishedAt() : release.createdAt())) {
                        created++;
                    }
                }
            }

            if (prsRes != null && prsRes.success() && !prsRes.notModified()) {
                repo.setEtagPrs(prsRes.eTag());
                List<GitHubSyncClient.GitHubPullRequest> prs = prsRes.items() != null ? prsRes.items() : List.of();
                for (var pr : prs) {
                    if (pr.mergedAt() == null) continue;
                    String extId = String.valueOf(pr.id());
                    List<String> labels = new ArrayList<>();
                    if (pr.labels() != null) {
                        pr.labels().stream().map(GitHubSyncClient.Label::name).forEach(labels::add);
                    }
                    if (pr.user() != null && pr.user().login() != null && pr.user().login().endsWith("[bot]")) {
                        labels.add("bot");
                    }
                    if (saveIfNew(repo, RepoEvent.EventType.PR, extId,
                            "#" + pr.number() + " " + pr.title(),
                            pr.body(),
                            pr.htmlUrl(),
                            labels,
                            pr.mergedAt())) {
                        created++;
                    }
                }
            }

            if (issuesRes != null && issuesRes.success() && !issuesRes.notModified()) {
                repo.setEtagIssues(issuesRes.eTag());
                List<GitHubSyncClient.GitHubIssue> issues = issuesRes.items() != null ? issuesRes.items() : List.of();
                for (var issue : issues) {
                    if (issue.pullRequest() != null) continue;
                    int reactions = issue.reactions() != null ? issue.reactions().totalCount() : 0;
                    if (issue.comments() < ISSUE_COMMENT_THRESHOLD && reactions < ISSUE_REACTION_THRESHOLD) {
                        continue;
                    }
                    String extId = String.valueOf(issue.id());
                    List<String> labels = issue.labels() == null
                            ? List.of()
                            : issue.labels().stream().map(GitHubSyncClient.Label::name).toList();
                    Instant published = issue.createdAt() != null ? issue.createdAt() : issue.updatedAt();
                    if (saveIfNew(repo, RepoEvent.EventType.ISSUE, extId,
                            "#" + issue.number() + " " + issue.title(),
                            issue.body(),
                            issue.htmlUrl(),
                            labels,
                            published)) {
                        created++;
                    }
                }
            }

            if (secRes != null && secRes.success() && !secRes.notModified()) {
                repo.setEtagSecurity(secRes.eTag());
                List<GitHubSyncClient.GitHubSecurityAdvisory> advisories = secRes.items() != null ? secRes.items() : List.of();
                for (var adv : advisories) {
                    if (adv.ghsaId() == null || adv.publishedAt() == null) continue;
                    List<String> labels = adv.severity() != null ? List.of(adv.severity()) : List.of();
                    if (saveIfNew(repo, RepoEvent.EventType.SECURITY, adv.ghsaId(),
                            nonBlank(adv.summary(), adv.ghsaId()),
                            adv.description(),
                            adv.htmlUrl(),
                            labels,
                            adv.publishedAt())) {
                        created++;
                    }
                }
            }

            if (markSynced) {
                repo.setLastSyncedAt(Instant.now());
            }
            repositoryRepository.save(repo);
            return created;
        });
        return result != null ? result : 0;
    }

    private boolean saveIfNew(
            Repository repo,
            RepoEvent.EventType type,
            String externalId,
            String title,
            String body,
            String url,
            List<String> labels,
            Instant publishedAt
    ) {
        if (repoEventRepository.existsByRepositoryIdAndEventTypeAndExternalId(repo.getId(), type, externalId)) {
            return false;
        }
        RepoEvent event = new RepoEvent();
        event.setRepository(repo);
        event.setEventType(type);
        event.setExternalId(externalId);
        event.setTitle(title != null ? title : "(untitled)");
        event.setBody(body);
        event.setUrl(url != null ? url : "https://github.com/" + repo.getFullName());
        event.setLabelsJson(toJson(labels));
        event.setPublishedAt(publishedAt != null ? publishedAt : Instant.now());
        try {
            Boolean saved = requiresNewTransactionTemplate.execute(txStatus -> {
                repoEventRepository.saveAndFlush(event);
                return Boolean.TRUE;
            });
            return Boolean.TRUE.equals(saved);
        } catch (DataIntegrityViolationException e) {
            return false;
        }
    }

    private void checkRateLimit(GitHubSyncClient.FetchResult<?> res) {
        if (res.rateLimited()) {
            Instant retryUntil = res.retryAfterSeconds() != null
                    ? Instant.now().plusSeconds(Math.max(10, res.retryAfterSeconds()))
                    : (res.rateLimitResetEpoch() != null
                    ? Instant.ofEpochSecond(res.rateLimitResetEpoch())
                    : Instant.now().plusSeconds(60));
            backoffUntil.set(retryUntil);
            log.warn("GitHub rate limited; backing off until {}", retryUntil);
            return;
        }
        int reserve = res.rateLimitLimit() != null
                ? Math.max(MIN_RATE_LIMIT_RESERVE, Math.min(100, res.rateLimitLimit() / 10))
                : MIN_RATE_LIMIT_RESERVE;
        if (res.rateLimitRemaining() != null && res.rateLimitRemaining() < reserve) {
            Instant reset = res.rateLimitResetEpoch() != null
                    ? Instant.ofEpochSecond(res.rateLimitResetEpoch())
                    : Instant.now().plusSeconds(300);
            backoffUntil.set(reset);
            log.warn("GitHub rate limit low ({} remaining, reserve {}); backing off until {}",
                    res.rateLimitRemaining(), reserve, reset);
        }
    }

    private boolean isBackedOff() {
        return Instant.now().isBefore(backoffUntil.get());
    }

    private String nonBlank(String primary, String fallback) {
        return (primary != null && !primary.isBlank()) ? primary : fallback;
    }

    private String toJson(List<String> labels) {
        try {
            return objectMapper.writeValueAsString(labels == null ? List.of() : labels);
        } catch (JacksonException e) {
            log.warn("Failed to serialize repository event labels: {}", e.getClass().getSimpleName());
            return "[]";
        }
    }

    public record SyncSummary(int reposProcessed, int newEventsCount, boolean rateLimited) {
    }
}
