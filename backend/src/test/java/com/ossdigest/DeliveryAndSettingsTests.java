package com.ossdigest;

import com.ossdigest.model.*;
import com.ossdigest.repository.*;
import com.ossdigest.service.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.time.Instant;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class DeliveryAndSettingsTests {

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
    private DigestDeliveryRepository deliveryRepository;

    @Autowired
    private DigestDeliveryService deliveryService;

    @Autowired
    private SummarizationService summarizationService;

    @Autowired
    private JwtService jwtService;

    @MockitoBean
    private EmailDeliveryService emailDeliveryService;

    @MockitoBean
    private TelegramDeliveryService telegramDeliveryService;

    private User user;
    private Subscription sub;
    private String jwt;

    @BeforeEach
    void setup() {
        deliveryRepository.deleteAll();
        repoSummaryRepository.deleteAll();
        repoEventRepository.deleteAll();
        subscriptionRepository.deleteAll();
        repositoryRepository.deleteAll();
        userRepository.deleteAll();

        User u = new User();
        u.setGithubId(3003L);
        u.setUsername("deliveryuser");
        u.setEmail("dev@example.com");
        user = userRepository.save(u);
        jwt = jwtService.generateToken(user.getId(), user.getUsername());

        Repository r = new Repository();
        r.setOwner("torvalds");
        r.setName("linux");
        r.setFullName("torvalds/linux");
        r = repositoryRepository.save(r);

        Subscription s = new Subscription();
        s.setUser(user);
        s.setRepository(r);
        sub = subscriptionRepository.save(s);

        when(emailDeliveryService.isConfigured()).thenReturn(true);
        when(telegramDeliveryService.isConfigured()).thenReturn(false);
        when(telegramDeliveryService.getBotUsername()).thenReturn("");
    }

    @Test
    void updatesSettingsAndHandlesOneClickPauseAction() throws Exception {
        mockMvc.perform(patch("/api/settings")
                        .header("Authorization", "Bearer " + jwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"new@example.com\",\"timezone\":\"Asia/Kolkata\",\"digestFrequency\":\"DAILY\",\"preferredHour\":9}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.email").value("new@example.com"))
                .andExpect(jsonPath("$.timezone").value("Asia/Kolkata"))
                .andExpect(jsonPath("$.digestFrequency").value("DAILY"))
                .andExpect(jsonPath("$.preferredHour").value(9));

        String actionToken = jwtService.generateSubscriptionActionToken(user.getId(), sub.getId(), "pause");
        mockMvc.perform(get("/api/actions/pause?token=" + actionToken))
                .andExpect(status().isOk());
        assertThat(subscriptionRepository.findById(sub.getId()).orElseThrow().isPaused()).isFalse();

        mockMvc.perform(post("/api/actions/pause?token=" + actionToken))
                .andExpect(status().isOk());

        Subscription updated = subscriptionRepository.findById(sub.getId()).orElseThrow();
        assertThat(updated.isPaused()).isTrue();
    }

    @Test
    void telegramFormattingHandlesAccentsAndSafeTruncation() {
        var longSection = new EmailDeliveryService.RepoDigestSection(
                "org/repo",
                java.util.stream.IntStream.range(0, 40)
                        .mapToObj(i -> new SummarizationService.HighlightItem(
                                "PR",
                                "Fix résumé & <auth> item " + i + " " + "x".repeat(80),
                                "https://github.com/org/repo/pull/" + i,
                                Instant.now()
                        ))
                        .toList(),
                "https://example.com/api/actions/pause?token=abc",
                "https://example.com/api/actions/unsubscribe?token=def"
        );
        TelegramDeliveryService tg = new TelegramDeliveryService(
                org.springframework.web.client.RestClient.builder(),
                "123456:test-token"
        );
        String msg = tg.formatDigestMessage(List.of(longSection));
        assertThat(msg).doesNotContain("&eacute;");
        assertThat(msg).contains("Additional updates available");

        var shortSection = new EmailDeliveryService.RepoDigestSection(
                "org/repo",
                List.of(new SummarizationService.HighlightItem(
                        "PR",
                        "Fix résumé & <auth>",
                        "https://github.com/org/repo/pull/1",
                        Instant.now()
                )),
                "https://example.com/api/actions/pause?token=abc",
                "https://example.com/api/actions/unsubscribe?token=def"
        );
        String shortMsg = tg.formatDigestMessage(List.of(shortSection));
        assertThat(shortMsg).contains("Fix résumé &amp; &lt;auth&gt;");
        assertThat(shortMsg).doesNotContain("&eacute;");
    }

    @Test
    void skipsEmptyDigestsAndPreventsDuplicateSends() {
        var window = summarizationService.currentPeriodWindow(RepoSummary.PeriodType.WEEKLY);

        // No events -> should skip without sending email
        var emptyResult = deliveryService.deliverToUser(user, RepoSummary.PeriodType.WEEKLY, window, false);
        assertThat(emptyResult.emailSent()).isFalse();
        verify(emailDeliveryService, never()).sendDigest(any(), any(), any());

        // Clear SKIPPED record and add an event
        deliveryRepository.deleteAll();
        RepoEvent event = new RepoEvent();
        event.setRepository(sub.getRepository());
        event.setEventType(RepoEvent.EventType.RELEASE);
        event.setExternalId("v6.14");
        event.setTitle("Linux 6.14");
        event.setUrl("https://github.com/torvalds/linux/releases/tag/v6.14");
        event.setLabelsJson("[\"release\"]");
        event.setPublishedAt(Instant.now());
        repoEventRepository.save(event);

        var first = deliveryService.deliverToUser(user, RepoSummary.PeriodType.WEEKLY, window, false);
        assertThat(first.emailSent()).isTrue();
        verify(emailDeliveryService, times(1)).sendDigest(eq("dev@example.com"), eq("deliveryuser"), any());

        // Second run for same period -> idempotency check prevents duplicate send
        var second = deliveryService.deliverToUser(user, RepoSummary.PeriodType.WEEKLY, window, false);
        assertThat(second.emailSent()).isFalse();
        verify(emailDeliveryService, times(1)).sendDigest(eq("dev@example.com"), eq("deliveryuser"), any());
    }
}
