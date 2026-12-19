package com.ossdigest.model;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "users")
public class User {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "github_id", nullable = false, unique = true)
    private Long githubId;

    @Column(nullable = false, length = 100)
    private String username;

    @Column(length = 255)
    private String email;

    @Column(name = "telegram_chat_id", length = 64)
    private String telegramChatId;

    @Column(name = "telegram_link_token", length = 64, unique = true)
    private String telegramLinkToken;

    @Column(name = "telegram_link_token_expires_at")
    private Instant telegramLinkTokenExpiresAt;

    @Column(nullable = false, length = 64)
    private String timezone = "UTC";

    @Column(name = "digest_frequency", nullable = false, length = 16)
    private String digestFrequency = "WEEKLY";

    @Column(name = "preferred_hour", nullable = false)
    private short preferredHour = 8;

    @Column(name = "github_access_token", columnDefinition = "TEXT")
    private String githubAccessToken;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt = Instant.now();

    public Long getId() {
        return id;
    }

    public Long getGithubId() {
        return githubId;
    }

    public void setGithubId(Long githubId) {
        this.githubId = githubId;
    }

    public String getUsername() {
        return username;
    }

    public void setUsername(String username) {
        this.username = username;
    }

    public String getEmail() {
        return email;
    }

    public void setEmail(String email) {
        this.email = email;
    }

    public String getTelegramChatId() {
        return telegramChatId;
    }

    public void setTelegramChatId(String telegramChatId) {
        this.telegramChatId = telegramChatId;
    }

    public String getTelegramLinkToken() {
        return telegramLinkToken;
    }

    public void setTelegramLinkToken(String telegramLinkToken) {
        this.telegramLinkToken = telegramLinkToken;
    }

    public Instant getTelegramLinkTokenExpiresAt() {
        return telegramLinkTokenExpiresAt;
    }

    public void setTelegramLinkTokenExpiresAt(Instant telegramLinkTokenExpiresAt) {
        this.telegramLinkTokenExpiresAt = telegramLinkTokenExpiresAt;
    }

    public String getTimezone() {
        return timezone;
    }

    public void setTimezone(String timezone) {
        this.timezone = timezone;
    }

    public String getDigestFrequency() {
        return digestFrequency;
    }

    public void setDigestFrequency(String digestFrequency) {
        this.digestFrequency = digestFrequency;
    }

    public short getPreferredHour() {
        return preferredHour;
    }

    public void setPreferredHour(short preferredHour) {
        this.preferredHour = preferredHour;
    }

    public String getGithubAccessToken() {
        return githubAccessToken;
    }

    public void setGithubAccessToken(String githubAccessToken) {
        this.githubAccessToken = githubAccessToken;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }
}
