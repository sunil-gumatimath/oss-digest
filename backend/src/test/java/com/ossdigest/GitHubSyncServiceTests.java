package com.ossdigest;

import com.ossdigest.model.RepoEvent;
import com.ossdigest.model.Repository;
import com.ossdigest.service.GitHubSyncClient;
import com.ossdigest.service.GitHubSyncService;
import com.ossdigest.repository.RepoEventRepository;
import com.ossdigest.repository.RepositoryRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;

import java.time.Instant;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;

@SpringBootTest
@ActiveProfiles("test")
class GitHubSyncServiceTests {

    @Autowired
    private GitHubSyncService syncService;

    @Autowired
    private RepositoryRepository repositoryRepository;

    @Autowired
    private RepoEventRepository repoEventRepository;

    @MockitoBean
    private GitHubSyncClient syncClient;

    private Repository repo;

    @BeforeEach
    void setup() {
        repoEventRepository.deleteAll();
        repositoryRepository.deleteAll();

        Repository r = new Repository();
        r.setOwner("spring-projects");
        r.setName("spring-boot");
        r.setFullName("spring-projects/spring-boot");
        repo = repositoryRepository.save(r);
    }

    @Test
    void syncsEventsAndRespectsEtagsAndDeduplication() {
        Instant now = Instant.now();

        when(syncClient.fetchReleases(eq("spring-projects"), eq("spring-boot"), any()))
                .thenReturn(new GitHubSyncClient.FetchResult<>(
                        false,
                        "\"rel-etag-1\"",
                        List.of(
                                new GitHubSyncClient.GitHubRelease(1L, "v3.4.3", "v3.4.3", "Notes", "https://github.com/r/1", false, false, now, now),
                                new GitHubSyncClient.GitHubRelease(2L, "v3.4.4-draft", "Draft", "Draft", "https://github.com/r/2", true, false, now, now)
                        ),
                        4999,
                        now.plusSeconds(3600).getEpochSecond()
                ));

        when(syncClient.fetchClosedPullRequests(eq("spring-projects"), eq("spring-boot"), any()))
                .thenReturn(new GitHubSyncClient.FetchResult<>(
                        false,
                        "\"pr-etag-1\"",
                        List.of(
                                new GitHubSyncClient.GitHubPullRequest(10L, 100, "Merged feature", "Body", "https://github.com/pr/100", now, new GitHubSyncClient.GitHubUser("alice"), List.of(new GitHubSyncClient.Label("feature"))),
                                new GitHubSyncClient.GitHubPullRequest(11L, 101, "Closed unmerged", "Body", "https://github.com/pr/101", null, new GitHubSyncClient.GitHubUser("bob"), List.of())
                        ),
                        4998,
                        now.plusSeconds(3600).getEpochSecond()
                ));

        when(syncClient.fetchOpenIssues(eq("spring-projects"), eq("spring-boot"), any()))
                .thenReturn(new GitHubSyncClient.FetchResult<>(
                        false,
                        "\"iss-etag-1\"",
                        List.of(
                                new GitHubSyncClient.GitHubIssue(20L, 200, "High signal bug", "Body", "https://github.com/i/200", 8, now, now, null, List.of(), new GitHubSyncClient.Reactions(2)),
                                new GitHubSyncClient.GitHubIssue(21L, 201, "Low signal", "Body", "https://github.com/i/201", 1, now, now, null, List.of(), new GitHubSyncClient.Reactions(0)),
                                new GitHubSyncClient.GitHubIssue(22L, 202, "Actually a PR", "Body", "https://github.com/i/202", 10, now, now, new Object(), List.of(), new GitHubSyncClient.Reactions(10))
                        ),
                        4997,
                        now.plusSeconds(3600).getEpochSecond()
                ));

        when(syncClient.fetchSecurityAdvisories(eq("spring-projects"), eq("spring-boot"), any()))
                .thenReturn(new GitHubSyncClient.FetchResult<>(
                        false,
                        "\"sec-etag-1\"",
                        List.of(
                                new GitHubSyncClient.GitHubSecurityAdvisory("GHSA-1234", "CVE-2026-0001", "Security fix", "Desc", "high", "https://github.com/advisories/GHSA-1234", now)
                        ),
                        4996,
                        now.plusSeconds(3600).getEpochSecond()
                ));

        GitHubSyncService.SyncSummary first = syncService.syncAllRepositories();
        assertThat(first.reposProcessed()).isEqualTo(1);
        assertThat(first.newEventsCount()).isEqualTo(4);
        assertThat(first.rateLimited()).isFalse();

        List<RepoEvent> events = repoEventRepository.findByRepositoryIdOrderByPublishedAtDesc(repo.getId());
        assertThat(events).hasSize(4);

        Repository updated = repositoryRepository.findById(repo.getId()).orElseThrow();
        assertThat(updated.getEtagReleases()).isEqualTo("\"rel-etag-1\"");
        assertThat(updated.getEtagPrs()).isEqualTo("\"pr-etag-1\"");
        assertThat(updated.getEtagIssues()).isEqualTo("\"iss-etag-1\"");
        assertThat(updated.getEtagSecurity()).isEqualTo("\"sec-etag-1\"");

        // Second sync returns 304 Not Modified for all endpoints
        when(syncClient.fetchReleases(eq("spring-projects"), eq("spring-boot"), eq("\"rel-etag-1\"")))
                .thenReturn(new GitHubSyncClient.FetchResult<>(true, "\"rel-etag-1\"", List.of(), 4996, now.plusSeconds(3600).getEpochSecond()));
        when(syncClient.fetchClosedPullRequests(eq("spring-projects"), eq("spring-boot"), eq("\"pr-etag-1\"")))
                .thenReturn(new GitHubSyncClient.FetchResult<>(true, "\"pr-etag-1\"", List.of(), 4996, now.plusSeconds(3600).getEpochSecond()));
        when(syncClient.fetchOpenIssues(eq("spring-projects"), eq("spring-boot"), eq("\"iss-etag-1\"")))
                .thenReturn(new GitHubSyncClient.FetchResult<>(true, "\"iss-etag-1\"", List.of(), 4996, now.plusSeconds(3600).getEpochSecond()));
        when(syncClient.fetchSecurityAdvisories(eq("spring-projects"), eq("spring-boot"), eq("\"sec-etag-1\"")))
                .thenReturn(new GitHubSyncClient.FetchResult<>(true, "\"sec-etag-1\"", List.of(), 4996, now.plusSeconds(3600).getEpochSecond()));

        GitHubSyncService.SyncSummary second = syncService.syncAllRepositories();
        assertThat(second.reposProcessed()).isEqualTo(1);
        assertThat(second.newEventsCount()).isEqualTo(0);
    }
}
