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
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import java.time.Instant;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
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

        // Topic filter matches relevant events ranked past the top 15
        Repository r = updated.getRepository();
        for (int i = 0; i < 16; i++) {
            RepoEvent pr = new RepoEvent();
            pr.setRepository(r);
            pr.setEventType(RepoEvent.EventType.RELEASE);
            pr.setExternalId("rel-noise-" + i);
            pr.setTitle("Release v19." + i);
            pr.setUrl("https://github.com/facebook/react/releases/tag/v19." + i);
            pr.setLabelsJson("[\"release\"]");
            pr.setPublishedAt(Instant.now());
            repoEventRepository.save(pr);
        }
        RepoEvent deepMatch = new RepoEvent();
        deepMatch.setRepository(r);
        deepMatch.setEventType(RepoEvent.EventType.PR);
        deepMatch.setExternalId("pr-deep");
        deepMatch.setTitle("Support kubernetes hydration probe");
        deepMatch.setUrl("https://github.com/facebook/react/pull/5000");
        deepMatch.setLabelsJson("[]");
        deepMatch.setPublishedAt(Instant.now().minusSeconds(60));
        repoEventRepository.save(deepMatch);

        var deepResult = summarizationService.getOrGenerateForSubscription(
                updated, RepoSummary.PeriodType.WEEKLY, window.start(), window.end());
        assertThat(deepResult).isPresent();
        assertThat(deepResult.get().highlights()).extracting(SummarizationService.HighlightItem::title)
                .contains("Support kubernetes hydration probe");
    }

    @Test
    void persistsAndInvalidatesCustomTopicDigestsInArchiveEndpoints() throws Exception {
        mockMvc.perform(patch("/api/subscriptions/" + sub.getId())
                        .header("Authorization", "Bearer " + jwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"topicFilter\":\"security\"}"))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/digests/generate?periodType=WEEKLY&repo=facebook/react")
                        .header("Authorization", "Bearer " + jwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].highlights[0].title").value("Fix XSS vulnerability in server renderer"));

        assertThat(repoSummaryRepository.findAll()).isEmpty();

        mockMvc.perform(get("/api/digests?repo=facebook/react")
                        .header("Authorization", "Bearer " + jwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].highlights[0].title").value("Fix XSS vulnerability in server renderer"));

        mockMvc.perform(patch("/api/subscriptions/" + sub.getId())
                        .header("Authorization", "Bearer " + jwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"topicFilter\":\"devtools\"}"))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/digests?repo=facebook/react")
                        .header("Authorization", "Bearer " + jwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(0));
    }
}
