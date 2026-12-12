package com.ossdigest;

import com.ossdigest.model.RepoEvent;
import com.ossdigest.model.RepoSummary;
import com.ossdigest.model.Repository;
import com.ossdigest.model.Subscription;
import com.ossdigest.model.User;
import com.ossdigest.repository.RepoEventRepository;
import com.ossdigest.repository.RepoSummaryRepository;
import com.ossdigest.repository.RepositoryRepository;
import com.ossdigest.repository.SubscriptionRepository;
import com.ossdigest.repository.UserRepository;
import com.ossdigest.service.JwtService;
import com.ossdigest.service.SummarizationService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import java.time.Instant;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class TopicFilterTests {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private RepositoryRepository repositoryRepository;

    @Autowired
    private SubscriptionRepository subscriptionRepository;

    @Autowired
    private RepoEventRepository repoEventRepository;

    @Autowired
    private RepoSummaryRepository repoSummaryRepository;

    @Autowired
    private SummarizationService summarizationService;

    @Autowired
    private JwtService jwtService;

    private Subscription sub;
    private String jwt;

    @BeforeEach
    void setup() {
        repoSummaryRepository.deleteAll();
        repoEventRepository.deleteAll();
        subscriptionRepository.deleteAll();
        repositoryRepository.deleteAll();
        userRepository.deleteAll();

        User u = new User();
        u.setGithubId(4004L);
        u.setUsername("topicuser");
        u = userRepository.save(u);
        jwt = jwtService.generateToken(u.getId(), u.getUsername());

        Repository r = new Repository();
        r.setOwner("facebook");
        r.setName("react");
        r.setFullName("facebook/react");
        r = repositoryRepository.save(r);

        Subscription s = new Subscription();
        s.setUser(u);
        s.setRepository(r);
        sub = subscriptionRepository.save(s);

        RepoEvent sec = new RepoEvent();
        sec.setRepository(r);
        sec.setEventType(RepoEvent.EventType.SECURITY);
        sec.setExternalId("sec-1");
        sec.setTitle("Fix XSS vulnerability in server renderer");
        sec.setUrl("https://github.com/facebook/react/security/advisories/sec-1");
        sec.setLabelsJson("[\"security\"]");
        sec.setPublishedAt(Instant.now());
        repoEventRepository.save(sec);

        RepoEvent feat = new RepoEvent();
        feat.setRepository(r);
        feat.setEventType(RepoEvent.EventType.PR);
        feat.setExternalId("pr-2");
        feat.setTitle("#999 Add DevTools timeline panel");
        feat.setUrl("https://github.com/facebook/react/pull/999");
        feat.setLabelsJson("[\"feature\"]");
        feat.setPublishedAt(Instant.now());
        repoEventRepository.save(feat);
    }

    @Test
    void savesAndFiltersCustomTopicWithoutPollutingSharedCache() throws Exception {
        mockMvc.perform(patch("/api/subscriptions/" + sub.getId())
                        .header("Authorization", "Bearer " + jwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"topicFilter\":\"security\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.topicFilter").value("security"));

        Subscription updated = subscriptionRepository.findById(sub.getId()).orElseThrow();
        var window = summarizationService.currentPeriodWindow(RepoSummary.PeriodType.WEEKLY);

        var filtered = summarizationService.getOrGenerateForSubscription(
                updated, RepoSummary.PeriodType.WEEKLY, window.start(), window.end());

        assertThat(filtered).isPresent();
        assertThat(filtered.get().highlights()).hasSize(1);
        assertThat(filtered.get().highlights().getFirst().title()).contains("XSS");
        assertThat(repoSummaryRepository.findAll()).isEmpty();

        // Non-matching topic filter returns empty
        updated.setTopicFilter("kubernetes");
        var empty = summarizationService.getOrGenerateForSubscription(
                updated, RepoSummary.PeriodType.WEEKLY, window.start(), window.end());
        assertThat(empty).isEmpty();
    }
}
