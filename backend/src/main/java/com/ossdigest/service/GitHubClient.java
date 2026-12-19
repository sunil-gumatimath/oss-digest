package com.ossdigest.service;

import com.fasterxml.jackson.annotation.JsonProperty;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

@Service
public class GitHubClient {

    private final RestClient restClient;
    private final String fallbackToken;

    public GitHubClient(
            RestClient.Builder builder,
            @Value("${GITHUB_TOKEN:}") String fallbackToken
    ) {
        this.restClient = builder
                .baseUrl("https://api.github.com")
                .defaultHeader(HttpHeaders.ACCEPT, "application/vnd.github+json")
                .defaultHeader("X-GitHub-Api-Version", "2022-11-28")
                .build();
        this.fallbackToken = isUsableToken(fallbackToken) ? fallbackToken.trim() : "";
    }

    private boolean isUsableToken(String token) {
        return token != null
                && !token.isBlank()
                && !token.startsWith("your-")
                && !token.startsWith("optional-");
    }

    public RepoInfo validatePublicRepo(String owner, String name, String userToken) {
        boolean usingUserToken = isUsableToken(userToken);
        String token = usingUserToken ? userToken.trim() : fallbackToken;
        try {
            return fetchPublicRepo(owner, name, token);
        } catch (HttpClientErrorException.Unauthorized e) {
            if (usingUserToken) {
                try {
                    return fetchPublicRepo(owner, name, fallbackToken);
                } catch (HttpClientErrorException.Unauthorized retryEx) {
                    throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "GitHub API error: " + retryEx.getStatusCode());
                }
            }
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "GitHub API error: " + e.getStatusCode());
        }
    }

    private RepoInfo fetchPublicRepo(String owner, String name, String token) {
        try {
            var spec = restClient.get().uri("/repos/{owner}/{name}", owner, name);
            if (!token.isBlank()) {
                spec = spec.header(HttpHeaders.AUTHORIZATION, "Bearer " + token);
            }
            GitHubRepoResponse repo = spec.retrieve().body(GitHubRepoResponse.class);
            if (repo == null || repo.isPrivate()) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Repository must exist and be public");
            }
            return new RepoInfo(repo.owner().login(), repo.name(), repo.fullName());
        } catch (HttpClientErrorException.NotFound e) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "GitHub repository not found: " + owner + "/" + name);
        } catch (HttpClientErrorException.Unauthorized e) {
            throw e;
        } catch (HttpClientErrorException e) {
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "GitHub API error: " + e.getStatusCode());
        }
    }

    public List<StarredRepo> getStarredRepos(String userToken) {
        if (userToken == null || userToken.isBlank()) {
            return List.of();
        }
        try {
            List<GitHubRepoResponse> repos = restClient.get()
                    .uri("/user/starred?per_page=50&sort=updated")
                    .header(HttpHeaders.AUTHORIZATION, "Bearer " + userToken)
                    .retrieve()
                    .body(new ParameterizedTypeReference<>() {});
            if (repos == null) {
                return List.of();
            }
            return repos.stream()
                    .filter(r -> !r.isPrivate())
                    .map(r -> new StarredRepo(
                            r.fullName(),
                            r.description(),
                            r.htmlUrl(),
                            r.stargazersCount()
                    ))
                    .toList();
        } catch (HttpClientErrorException e) {
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "Failed to fetch GitHub stars");
        }
    }

    public record RepoInfo(String owner, String name, String fullName) {
    }

    public record StarredRepo(
            String fullName,
            String description,
            String htmlUrl,
            int stargazersCount
    ) {
    }

    private record GitHubRepoResponse(
            String name,
            @JsonProperty("full_name") String fullName,
            @JsonProperty("private") boolean isPrivate,
            String description,
            @JsonProperty("html_url") String htmlUrl,
            @JsonProperty("stargazers_count") int stargazersCount,
            Owner owner
    ) {
        private record Owner(String login) {
        }
    }
}
