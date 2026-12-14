package com.ossdigest;

import com.ossdigest.model.User;
import com.ossdigest.repository.UserRepository;
import com.ossdigest.service.AuthCodeService;
import com.ossdigest.service.JwtService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class AuthSecurityTests {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JwtService jwtService;

    @Autowired
    private AuthCodeService authCodeService;

    @Autowired
    private UserRepository userRepository;

    @Test
    void rejectsWeakDefaultAndBlankJwtSecrets() {
        assertThatThrownBy(() -> new JwtService(""))
                .isInstanceOf(IllegalStateException.class);
        assertThatThrownBy(() -> new JwtService("short-secret"))
                .isInstanceOf(IllegalStateException.class);
        assertThatThrownBy(() -> new JwtService("change-me-to-a-secure-256-bit-random-secret-key"))
                .isInstanceOf(IllegalStateException.class);
    }

    @Test
    void isolatesSessionAndActionTokens() {
        String sessionToken = jwtService.generateToken(42L, "alice");
        String pauseToken = jwtService.generateSubscriptionActionToken(42L, 7L, "pause");

        assertThat(jwtService.parseUserId(sessionToken)).isEqualTo(42L);
        assertThatThrownBy(() -> jwtService.parseUserId(pauseToken))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> jwtService.parseSubscriptionActionToken(sessionToken, "pause"))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> jwtService.parseSubscriptionActionToken(pauseToken, "unsubscribe"))
                .isInstanceOf(IllegalArgumentException.class);
        assertThat(jwtService.parseSubscriptionActionToken(pauseToken, "pause").subscriptionId()).isEqualTo(7L);
    }

    @Test
    void exchangesAuthCodeOnceAndRejectsActionTokensOnApi() throws Exception {
        User u = userRepository.findByGithubId(9001L).orElseGet(() -> {
            User created = new User();
            created.setGithubId(9001L);
            created.setUsername("authsec");
            return userRepository.save(created);
        });

        String actionToken = jwtService.generateSubscriptionActionToken(u.getId(), 1L, "pause");
        mockMvc.perform(get("/api/me").header("Authorization", "Bearer " + actionToken))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(get("/api/me").session(new MockHttpSession()))
                .andExpect(status().isUnauthorized());

        String code = authCodeService.issueCode(u.getId(), u.getUsername());
        mockMvc.perform(post("/api/auth/exchange")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"code\":\"" + code + "\"}"))
                .andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(jsonPath("$.token").isNotEmpty());

        mockMvc.perform(post("/api/auth/exchange")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"code\":\"" + code + "\"}"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void enforcesCsrfOnWebAndNonBearerApiRequests() throws Exception {
        mockMvc.perform(post("/logout"))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/logout").with(csrf()))
                .andExpect(status().is3xxRedirection());

        mockMvc.perform(post("/api/sync/trigger"))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/api/sync/trigger")
                        .header("Authorization", "Bearer invalid-token"))
                .andExpect(status().isUnauthorized());
    }
}
