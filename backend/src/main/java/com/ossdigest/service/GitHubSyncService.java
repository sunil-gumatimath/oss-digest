package com.ossdigest.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.ossdigest.model.RepoEvent;
import com.ossdigest.model.Repository;
import com.ossdigest.repository.RepoEventRepository;
import com.ossdigest.repository.RepositoryRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.concurrent.atomic.AtomicReference;

@Service
public class GitHubSyncService {

    private static final Logger log = LoggerFactory.getLogger(GitHubSyncService.class);
    private static final int RATE_LIMIT_BACKOFF_THRESHOLD = 100;
    private static final int ISSUE_COMMENT_THRESHOLD = 5;
    private static final int ISSUE_REACTION_THRESHOLD = 5;

    private final RepositoryRepository repositoryRepository;
    private final RepoEventRepository repoEventRepository;
    private final GitHubSyncClient syncClient;
    private final ObjectMapper objectMapper;
    private final AtomicReference<Instant> backoffUntil = new AtomicReference<>(Instant.EPOCH);

    public GitHubSyncService(
            RepositoryRepository repositoryRepository,
            RepoEventRepository repoEventRepository,
            GitHubSyncClient syncClient,
            ObjectMapper objectMapper
    ) {
        this.repositoryRepository = repositoryRepository;
        this.repoEventRepository = repoEventRepository;
        this.syncClient = syncClient;
        this.objectMapper = objectMapper;
    }

    public SyncSummary syncAllRepositories() {
        Instant now = Instant.now();
        Instant until = backoffUntil.get();
        if (now.isBefore(until)) {
            log.warn("Skipping GitHub sync due to rate-limit backoff until {}", until);
            return new SyncSummary(0, 0, true);
        }

        List<Repository> repos = repositoryRepository.findAll();
        int processed = 0;
        int created = 0;
        boolean rateLimited = false;

        for (Repository repo : repos) {
            if (Instant.now().isBefore(backoffUntil.get())) {
                rateLimited = true;
                break;
            }
            created += syncRepository(repo);
            processed++;
        }

        return new SyncSummary(processed, created, rateLimited);
    }

    @Transactional
    public int syncRepository(Repository repo) {
        int created = 0;
        String owner = repo.getOwner();
        String name = repo.getName();

        var releasesRes = syncClient.fetchReleases(owner, name, repo.getEtagReleases());
        checkRateLimit(releasesRes);
        if (!releasesRes.notModified()) {
            repo.setEtagReleases(releasesRes.eTag());
            for (var release : releasesRes.items()) {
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

        if (isBackedOff()) {
            repo.setLastSyncedAt(Instant.now());
            repositoryRepository.save(repo);
            return created;
        }

        var prsRes = syncClient.fetchClosedPullRequests(owner, name, repo.getEtagPrs());
        checkRateLimit(prsRes);
        if (!prsRes.notModified()) {
            repo.setEtagPrs(prsRes.eTag());
            for (var pr : prsRes.items()) {
                if (pr.mergedAt() == null) continue;
                String extId = String.valueOf(pr.id());
                List<String> labels = pr.labels() == null ? List.of() : pr.labels().stream().map(GitHubSyncClient.Label::name).toList();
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

        if (isBackedOff()) {
            repo.setLastSyncedAt(Instant.now());
            repositoryRepository.save(repo);
            return created;
        }

        var issuesRes = syncClient.fetchOpenIssues(owner, name, repo.getEtagIssues());
        checkRateLimit(issuesRes);
        if (!issuesRes.notModified()) {
            repo.setEtagIssues(issuesRes.eTag());
            for (var issue : issuesRes.items()) {
                if (issue.pullRequest() != null) continue;
                int reactions = issue.reactions() != null ? issue.reactions().totalCount() : 0;
                if (issue.comments() < ISSUE_COMMENT_THRESHOLD && reactions < ISSUE_REACTION_THRESHOLD) {
                    continue;
                }
                String extId = String.valueOf(issue.id());
                List<String> labels = issue.labels() == null ? List.of() : issue.labels().stream().map(GitHubSyncClient.Label::name).toList();
                Instant published = issue.updatedAt() != null ? issue.updatedAt() : issue.createdAt();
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

        if (!isBackedOff()) {
            var secRes = syncClient.fetchSecurityAdvisories(owner, name, repo.getEtagSecurity());
            checkRateLimit(secRes);
            if (!secRes.notModified()) {
                repo.setEtagSecurity(secRes.eTag());
                for (var adv : secRes.items()) {
                    if (adv.ghsaId() == null) continue;
                    List<String> labels = adv.severity() != null ? List.of(adv.severity()) : List.of();
                    if (saveIfNew(repo, RepoEvent.EventType.SECURITY, adv.ghsaId(),
                            nonBlank(adv.summary(), adv.ghsaId()),
                            adv.description(),
                            adv.htmlUrl(),
                            labels,
                            adv.publishedAt() != null ? adv.publishedAt() : Instant.now())) {
                        created++;
                    }
                }
            }
        }

        repo.setLastSyncedAt(Instant.now());
        repositoryRepository.save(repo);
        return created;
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
        repoEventRepository.save(event);
        return true;
    }

    private void checkRateLimit(GitHubSyncClient.FetchResult<?> res) {
        if (res.rateLimitRemaining() != null && res.rateLimitRemaining() < RATE_LIMIT_BACKOFF_THRESHOLD) {
            Instant reset = res.rateLimitResetEpoch() != null
                    ? Instant.ofEpochSecond(res.rateLimitResetEpoch())
                    : Instant.now().plusSeconds(300);
            backoffUntil.set(reset);
            log.warn("GitHub rate limit low ({} remaining); backing off until {}", res.rateLimitRemaining(), reset);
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
        } catch (JsonProcessingException e) {
            return "[]";
        }
    }

    public record SyncSummary(int reposProcessed, int newEventsCount, boolean rateLimited) {
    }
}
