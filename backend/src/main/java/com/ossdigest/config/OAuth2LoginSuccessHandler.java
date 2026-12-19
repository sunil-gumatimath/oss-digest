package com.ossdigest.config;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.ossdigest.model.User;
import com.ossdigest.repository.UserRepository;
import com.ossdigest.service.AuthCodeService;
import com.ossdigest.service.TokenEncryptionService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.HttpHeaders;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.client.OAuth2AuthorizedClient;
import org.springframework.security.oauth2.client.OAuth2AuthorizedClientService;
import org.springframework.security.oauth2.client.authentication.OAuth2AuthenticationToken;
import org.springframework.security.oauth2.core.user.OAuth2User;
import org.springframework.security.web.authentication.AuthenticationSuccessHandler;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;
import org.springframework.web.util.UriComponentsBuilder;

import java.io.IOException;
import java.util.List;

@Component
public class OAuth2LoginSuccessHandler implements AuthenticationSuccessHandler {

    private static final Logger log = LoggerFactory.getLogger(OAuth2LoginSuccessHandler.class);

    private final UserRepository userRepository;
    private final AuthCodeService authCodeService;
    private final TokenEncryptionService tokenEncryptionService;
    private final OAuth2AuthorizedClientService authorizedClientService;
    private final RestClient githubRestClient;
    private final String frontendUrl;

    public OAuth2LoginSuccessHandler(
            UserRepository userRepository,
            AuthCodeService authCodeService,
            TokenEncryptionService tokenEncryptionService,
            OAuth2AuthorizedClientService authorizedClientService,
            RestClient.Builder restClientBuilder,
            @Value("${app.frontend-url:http://localhost:5173}") String frontendUrl
    ) {
        this.userRepository = userRepository;
        this.authCodeService = authCodeService;
        this.tokenEncryptionService = tokenEncryptionService;
        this.authorizedClientService = authorizedClientService;
        this.githubRestClient = restClientBuilder
                .baseUrl("https://api.github.com")
                .defaultHeader(HttpHeaders.ACCEPT, "application/vnd.github+json")
                .defaultHeader("X-GitHub-Api-Version", "2022-11-28")
                .build();
        this.frontendUrl = frontendUrl;
    }

    @Override
    public void onAuthenticationSuccess(
            HttpServletRequest request,
            HttpServletResponse response,
            Authentication authentication
    ) throws IOException {
        OAuth2AuthenticationToken oauthToken = (OAuth2AuthenticationToken) authentication;
        OAuth2User oauthUser = oauthToken.getPrincipal();

        Number githubIdNum = oauthUser.getAttribute("id");
        if (githubIdNum == null) {
            throw new IllegalStateException("GitHub user id missing");
        }
        Long githubId = githubIdNum.longValue();
        String username = oauthUser.getAttribute("login");
        String email = oauthUser.getAttribute("email");

        OAuth2AuthorizedClient client = authorizedClientService.loadAuthorizedClient(
                oauthToken.getAuthorizedClientRegistrationId(),
                oauthToken.getName()
        );
        String accessToken = client != null && client.getAccessToken() != null
                ? client.getAccessToken().getTokenValue()
                : null;

        if ((email == null || email.isBlank()) && accessToken != null) {
            email = fetchPrimaryEmail(accessToken);
        }

        User user = userRepository.findByGithubId(githubId).orElseGet(User::new);
        user.setGithubId(githubId);
        user.setUsername(username != null ? username : "github-" + githubId);
        if (email != null && !email.isBlank() && (user.getEmail() == null || user.getEmail().isBlank())) {
            user.setEmail(email);
        }
        if (accessToken != null) {
            user.setGithubAccessToken(tokenEncryptionService.encrypt(accessToken));
        }
        user = userRepository.save(user);

        String code = authCodeService.issueCode(user.getId(), user.getUsername());
        String redirectUrl = UriComponentsBuilder.fromUriString(frontendUrl)
                .path("/auth/callback")
                .queryParam("code", code)
                .build()
                .toUriString();

        SecurityContextHolder.clearContext();
        HttpSession session = request.getSession(false);
        if (session != null) {
            session.invalidate();
        }

        response.sendRedirect(redirectUrl);
    }

    private String fetchPrimaryEmail(String accessToken) {
        try {
            List<GitHubEmail> emails = githubRestClient.get()
                    .uri("/user/emails")
                    .header(HttpHeaders.AUTHORIZATION, "Bearer " + accessToken)
                    .retrieve()
                    .body(new ParameterizedTypeReference<>() {});
            if (emails == null || emails.isEmpty()) {
                return null;
            }
            return emails.stream()
                    .filter(e -> e.verified() && e.primary() && e.email() != null && !e.email().isBlank())
                    .map(GitHubEmail::email)
                    .findFirst()
                    .orElseGet(() -> emails.stream()
                            .filter(e -> e.verified() && e.email() != null && !e.email().isBlank())
                            .map(GitHubEmail::email)
                            .findFirst()
                            .orElse(null));
        } catch (RestClientResponseException e) {
            log.debug("Unable to fetch private primary email from GitHub: HTTP {}", e.getStatusCode().value());
            return null;
        } catch (Exception e) {
            log.debug("Unable to fetch private primary email from GitHub: {}", e.getClass().getSimpleName());
            return null;
        }
    }

    private record GitHubEmail(
            String email,
            boolean primary,
            boolean verified,
            @JsonProperty("visibility") String visibility
    ) {
    }
}
