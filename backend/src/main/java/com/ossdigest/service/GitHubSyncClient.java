package com.ossdigest.service;

import com.fasterxml.jackson.annotation.JsonProperty;
import tools.jackson.core.JacksonException;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;

import java.io.IOException;
import java.time.Instant;
import java.util.List;

@Service
public class GitHubSyncClient {

    private static final Logger log = LoggerFactory.getLogger(GitHubSyncClient.class);

    private final RestClient restClient;
    private final ObjectMapper objectMapper;
    private final String fallbackToken;

    public GitHubSyncClient(
            RestClient.Builder builder,
            ObjectMapper objectMapper,
            @Value("${GITHUB_TOKEN:}") String fallbackToken
    ) {
        this.restClient = builder
                .baseUrl("https://api.github.com")
                .defaultHeader(HttpHeaders.ACCEPT, "application/vnd.github+json")
                .defaultHeader("X-GitHub-Api-Version", "2022-11-28")
                .build();
        this.objectMapper = objectMapper;
        this.fallbackToken = isUsableToken(fallbackToken) ? fallbackToken.trim() : "";
        if (this.fallbackToken.isEmpty()) {
            log.warn("GITHUB_TOKEN is not configured; public repository sync will use GitHub's 60 req/hr unauthenticated quota");
        }
    }

    private boolean isUsableToken(String token) {
        return token != null
                && !token.isBlank()
                && !token.startsWith("your-")
                && !token.startsWith("optional-");
    }

    public FetchResult<GitHubRelease> fetchReleases(String owner, String name, String eTag) {
        return fetchList(
                "/repos/{owner}/{name}/releases?per_page=10",
                owner,
                name,
                eTag,
                new TypeReference<>() {}
        );
    }

    public FetchResult<GitHubPullRequest> fetchClosedPullRequests(String owner, String name, String eTag) {
        return fetchList(
                "/repos/{owner}/{name}/pulls?state=closed&sort=updated&direction=desc&per_page=20",
                owner,
                name,
                eTag,
                new TypeReference<>() {}
        );
    }

    public FetchResult<GitHubIssue> fetchOpenIssues(String owner, String name, String eTag) {
        return fetchList(
                "/repos/{owner}/{name}/issues?state=open&sort=updated&direction=desc&per_page=20",
                owner,
                name,
                eTag,
                new TypeReference<>() {}
        );
    }

    public FetchResult<GitHubSecurityAdvisory> fetchSecurityAdvisories(String owner, String name, String eTag) {
        return fetchList(
                "/repos/{owner}/{name}/security-advisories?state=published&per_page=10",
                owner,
                name,
                eTag,
                new TypeReference<>() {}
        );
    }

    private <T> FetchResult<T> fetchList(
            String uriTemplate,
            String owner,
            String name,
            String eTag,
            TypeReference<List<T>> typeRef
    ) {
        var spec = restClient.get().uri(uriTemplate, owner, name);
        String logTarget = owner + "/" + name + " (" + uriTemplate + ")";
        if (!fallbackToken.isEmpty()) {
            spec = spec.header(HttpHeaders.AUTHORIZATION, "Bearer " + fallbackToken);
        }
        if (eTag != null && !eTag.isBlank()) {
            spec = spec.header(HttpHeaders.IF_NONE_MATCH, eTag);
        }

        try {
            return spec.exchange((request, response) -> {
                int status = response.getStatusCode().value();
                String newEtag = response.getHeaders().getFirst(HttpHeaders.ETAG);
                Integer remaining = parseIntHeader(response.getHeaders().getFirst("X-RateLimit-Remaining"));
                Integer limit = parseIntHeader(response.getHeaders().getFirst("X-RateLimit-Limit"));
                Long resetEpoch = parseLongHeader(response.getHeaders().getFirst("X-RateLimit-Reset"));
                Long retryAfter = parseLongHeader(response.getHeaders().getFirst(HttpHeaders.RETRY_AFTER));

                if (status == HttpStatus.NOT_MODIFIED.value()) {
                    return new FetchResult<>(true, true, false, newEtag != null ? newEtag : eTag,
                            List.of(), remaining, limit, resetEpoch, retryAfter);
                }
                if (status == 429 || (status == HttpStatus.FORBIDDEN.value()
                        && (retryAfter != null || (remaining != null && remaining == 0)))) {
                    log.warn("GitHub rate limit / throttle ({}) for {}", status, logTarget);
                    return new FetchResult<>(false, false, true, eTag,
                            List.of(), remaining, limit, resetEpoch, retryAfter != null ? retryAfter : 60L);
                }
                if (status == HttpStatus.NOT_FOUND.value() || status == HttpStatus.FORBIDDEN.value()) {
                    log.debug("GitHub returned {} for {}", status, logTarget);
                    return new FetchResult<>(false, false, false, eTag,
                            List.of(), remaining, limit, resetEpoch, null);
                }
                if (status >= 400) {
                    log.warn("GitHub returned HTTP {} for {}", status, logTarget);
                    return new FetchResult<>(false, false, false, eTag,
                            List.of(), remaining, limit, resetEpoch, null);
                }

                try (var bodyStream = response.getBody()) {
                    List<T> items = objectMapper.readValue(bodyStream, typeRef);
                    return new FetchResult<>(true, false, false, newEtag,
                            items, remaining, limit, resetEpoch, null);
                } catch (IOException | JacksonException e) {
                    log.warn("Failed to parse GitHub response for {}: {}", logTarget, e.getClass().getSimpleName());
                    return new FetchResult<>(false, false, false, eTag,
                            List.of(), remaining, limit, resetEpoch, null);
                }
            });
        } catch (Exception e) {
            log.warn("GitHub request failed for {}: {}", logTarget, e.getClass().getSimpleName());
            return new FetchResult<>(false, false, false, eTag, List.of(), null, null, null, null);
        }
    }

    private Integer parseIntHeader(String value) {
        if (value == null || value.isBlank()) return null;
        try {
            return Integer.parseInt(value.trim());
        } catch (NumberFormatException e) {
            return null;
        }
    }

    private Long parseLongHeader(String value) {
        if (value == null || value.isBlank()) return null;
        try {
            return Long.parseLong(value.trim());
        } catch (NumberFormatException e) {
            return null;
        }
    }

    public record FetchResult<T>(
            boolean success,
            boolean notModified,
            boolean rateLimited,
            String eTag,
            List<T> items,
            Integer rateLimitRemaining,
            Integer rateLimitLimit,
            Long rateLimitResetEpoch,
            Long retryAfterSeconds
    ) {
        public FetchResult(
                boolean notModified,
                String eTag,
                List<T> items,
                Integer rateLimitRemaining,
                Long rateLimitResetEpoch
        ) {
            this(true, notModified, false, eTag, items, rateLimitRemaining, null, rateLimitResetEpoch, null);
        }
    }

    public record Label(String name) {
    }

    public record GitHubUser(String login) {
    }

    public record Reactions(@JsonProperty("total_count") int totalCount) {
    }

    public record GitHubRelease(
            long id,
            @JsonProperty("tag_name") String tagName,
            String name,
            String body,
            @JsonProperty("html_url") String htmlUrl,
            boolean draft,
            boolean prerelease,
            @JsonProperty("published_at") Instant publishedAt,
            @JsonProperty("created_at") Instant createdAt
    ) {
    }

    public record GitHubPullRequest(
            long id,
            int number,
            String title,
            String body,
            @JsonProperty("html_url") String htmlUrl,
            @JsonProperty("merged_at") Instant mergedAt,
            GitHubUser user,
            List<Label> labels
    ) {
    }

    public record GitHubIssue(
            long id,
            int number,
            String title,
            String body,
            @JsonProperty("html_url") String htmlUrl,
            int comments,
            @JsonProperty("created_at") Instant createdAt,
            @JsonProperty("updated_at") Instant updatedAt,
            @JsonProperty("pull_request") Object pullRequest,
            List<Label> labels,
            Reactions reactions
    ) {
    }

    public record GitHubSecurityAdvisory(
            @JsonProperty("ghsa_id") String ghsaId,
            @JsonProperty("cve_id") String cveId,
            String summary,
            String description,
            String severity,
            @JsonProperty("html_url") String htmlUrl,
            @JsonProperty("published_at") Instant publishedAt
    ) {
    }
}
