package com.ossdigest;

import com.ossdigest.model.Repository;
import com.ossdigest.model.Subscription;
import com.ossdigest.model.User;
import com.ossdigest.repository.RepositoryRepository;
import com.ossdigest.repository.SubscriptionRepository;
import com.ossdigest.repository.UserRepository;
import com.ossdigest.service.GitHubClient;
import com.ossdigest.service.JwtService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import static org.assertj.core.api.Assertions.assertThat;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class SubscriptionControllerTests {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private RepositoryRepository repositoryRepository;

    @Autowired
    private SubscriptionRepository subscriptionRepository;

    @Autowired
    private JwtService jwtService;

    @MockitoBean
    private GitHubClient gitHubClient;

    private String jwt;
    private User user;

    @BeforeEach
    void setup() {
        user = userRepository.findByGithubId(1001L).orElseGet(() -> {
            User u = new User();
            u.setGithubId(1001L);
            u.setUsername("testdev");
            u.setEmail("test@example.com");
            return userRepository.save(u);
        });
        jwt = jwtService.generateToken(user.getId(), user.getUsername());
    }

    @Test
    void unauthenticatedApiReturns401() throws Exception {
        mockMvc.perform(get("/api/subscriptions"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void meAndSubscriptionCrudLifecycle() throws Exception {
        mockMvc.perform(get("/api/me").header("Authorization", "Bearer " + jwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.username").value("testdev"));

        when(gitHubClient.validatePublicRepo(eq("spring-projects"), eq("spring-boot"), any()))
                .thenReturn(new GitHubClient.RepoInfo("spring-projects", "spring-boot", "spring-projects/spring-boot"));

        String createBody = mockMvc.perform(post("/api/subscriptions")
                        .header("Authorization", "Bearer " + jwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"repo\":\"spring-projects/spring-boot\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.fullName").value("spring-projects/spring-boot"))
                .andExpect(jsonPath("$.includeReleases").value(true))
                .andReturn()
                .getResponse()
                .getContentAsString();

        // Extract id using simple regex
        String id = createBody.replaceAll(".*\"id\":(\\d+).*", "$1");

        mockMvc.perform(patch("/api/subscriptions/" + id)
                        .header("Authorization", "Bearer " + jwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"includeIssues\":true,\"isPaused\":true}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.includeIssues").value(true))
                .andExpect(jsonPath("$.isPaused").value(true));

        mockMvc.perform(get("/api/subscriptions").header("Authorization", "Bearer " + jwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].fullName").value("spring-projects/spring-boot"));

        mockMvc.perform(delete("/api/subscriptions/" + id).header("Authorization", "Bearer " + jwt))
                .andExpect(status().isNoContent());
    }

    @Test
    void publicActionsRequirePostAndRejectInvalidOrMismatchedTokens() throws Exception {
        Repository r = repositoryRepository.findByFullNameIgnoreCase("octocat/hello-world").orElseGet(() -> {
            Repository repo = new Repository();
            repo.setOwner("octocat");
            repo.setName("hello-world");
            repo.setFullName("octocat/hello-world");
            return repositoryRepository.save(repo);
        });
        Subscription sub = new Subscription();
        sub.setUser(user);
        sub.setRepository(r);
        sub = subscriptionRepository.save(sub);

        String pauseToken = jwtService.generateSubscriptionActionToken(user.getId(), sub.getId(), "pause");

        // GET renders confirmation without mutating
        mockMvc.perform(get("/api/actions/pause").param("token", pauseToken))
                .andExpect(status().isOk());
        assertThat(subscriptionRepository.findById(sub.getId()).orElseThrow().isPaused()).isFalse();

        // Pause token cannot trigger unsubscribe
        mockMvc.perform(post("/api/actions/unsubscribe").param("token", pauseToken))
                .andExpect(status().isBadRequest());
        assertThat(subscriptionRepository.findById(sub.getId())).isPresent();

        // Invalid token returns 400 HTML
        mockMvc.perform(get("/api/actions/pause").param("token", "not-a-valid-token"))
                .andExpect(status().isBadRequest());

        // POST pause succeeds
        mockMvc.perform(post("/api/actions/pause").param("token", pauseToken))
                .andExpect(status().isOk());
        assertThat(subscriptionRepository.findById(sub.getId()).orElseThrow().isPaused()).isTrue();
    }
}
