package com.ossdigest;

import com.ossdigest.service.EventFilterService;
import com.ossdigest.model.RepoEvent;
import com.ossdigest.model.Repository;
import com.ossdigest.model.Subscription;
import com.ossdigest.model.User;
import com.ossdigest.repository.RepoEventRepository;
import com.ossdigest.repository.RepoSummaryRepository;
import com.ossdigest.repository.RepositoryRepository;
import com.ossdigest.repository.SubscriptionRepository;
import com.ossdigest.repository.UserRepository;
import com.ossdigest.service.JwtService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import java.time.Instant;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class DigestAndFilterTests {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private EventFilterService eventFilterService;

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
    private JwtService jwtService;

    private String jwt;
    private Repository repo;

    @BeforeEach
    void setup() {
        repoSummaryRepository.deleteAll();
        repoEventRepository.deleteAll();
        subscriptionRepository.deleteAll();
        repositoryRepository.deleteAll();
        userRepository.deleteAll();

        User user = new User();
        user.setGithubId(2002L);
        user.setUsername("digestuser");
        user = userRepository.save(user);
        jwt = jwtService.generateToken(user.getId(), user.getUsername());

        Repository r = new Repository();
        r.setOwner("vercel");
        r.setName("next.js");
        r.setFullName("vercel/next.js");
        repo = repositoryRepository.save(r);

        Subscription sub = new Subscription();
        sub.setUser(user);
        sub.setRepository(repo);
        subscriptionRepository.save(sub);
    }

    @Test
    void filtersOutBotAndChoreNoiseButKeepsSecurityAndReleases() {
        Instant now = Instant.now();

        RepoEvent botPr = new RepoEvent();
        botPr.setRepository(repo);
        botPr.setEventType(RepoEvent.EventType.PR);
        botPr.setExternalId("bot-1");
        botPr.setTitle("#12 chore(deps): bump dependabot[bot]");
        botPr.setUrl("https://github.com/vercel/next.js/pull/12");
        botPr.setLabelsJson("[]");
        botPr.setPublishedAt(now);

        RepoEvent release = new RepoEvent();
        release.setRepository(repo);
        release.setEventType(RepoEvent.EventType.RELEASE);
        release.setExternalId("rel-1");
        release.setTitle("v15.2.0");
        release.setUrl("https://github.com/vercel/next.js/releases/tag/v15.2.0");
        release.setLabelsJson("[\"release\"]");
        release.setPublishedAt(now);

        RepoEvent security = new RepoEvent();
        security.setRepository(repo);
        security.setEventType(RepoEvent.EventType.SECURITY);
        security.setExternalId("GHSA-9999");
        security.setTitle("Critical SSRF fix");
        security.setUrl("https://github.com/vercel/next.js/security/advisories/GHSA-9999");
        security.setLabelsJson("[\"critical\"]");
        security.setPublishedAt(now);

        List<RepoEvent> filtered = eventFilterService.filterAndRank(List.of(botPr, release, security));
        assertThat(filtered).extracting(RepoEvent::getExternalId)
                .containsExactly("GHSA-9999", "rel-1");
    }

    @Test
    void generatesAndCachesDigestAndListsArchive() throws Exception {
        Instant now = Instant.now();

        RepoEvent rel = new RepoEvent();
        rel.setRepository(repo);
        rel.setEventType(RepoEvent.EventType.RELEASE);
        rel.setExternalId("rel-100");
        rel.setTitle("v15.2.0 Release");
        rel.setUrl("https://github.com/vercel/next.js/releases/tag/v15.2.0");
        rel.setLabelsJson("[\"release\"]");
        rel.setPublishedAt(now);
        repoEventRepository.save(rel);

        mockMvc.perform(post("/api/digests/generate?periodType=WEEKLY")
                        .header("Authorization", "Bearer " + jwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].repoFullName").value("vercel/next.js"))
                .andExpect(jsonPath("$[0].highlights[0].title").value("v15.2.0 Release"));

        mockMvc.perform(get("/api/digests?repo=vercel/next.js")
                        .header("Authorization", "Bearer " + jwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].repoFullName").value("vercel/next.js"));
    }
}
