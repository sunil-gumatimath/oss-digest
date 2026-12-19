package com.ossdigest.controller;

import com.ossdigest.model.User;
import com.ossdigest.service.GitHubClient;
import com.ossdigest.service.TokenEncryptionService;
import com.ossdigest.repository.UserRepository;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

@RestController
@RequestMapping("/api/github")
public class GitHubController {

    private final UserRepository userRepository;
    private final GitHubClient gitHubClient;
    private final TokenEncryptionService tokenEncryptionService;

    public GitHubController(
            UserRepository userRepository,
            GitHubClient gitHubClient,
            TokenEncryptionService tokenEncryptionService
    ) {
        this.userRepository = userRepository;
        this.gitHubClient = gitHubClient;
        this.tokenEncryptionService = tokenEncryptionService;
    }

    @GetMapping("/stars")
    public List<GitHubClient.StarredRepo> stars(Authentication authentication) {
        if (authentication == null || !(authentication.getPrincipal() instanceof Long userId)) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authentication required");
        }
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "User not found"));
        return gitHubClient.getStarredRepos(tokenEncryptionService.decrypt(user.getGithubAccessToken()));
    }
}
