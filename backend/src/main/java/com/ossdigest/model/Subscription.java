package com.ossdigest.model;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "subscriptions", uniqueConstraints = {
        @UniqueConstraint(columnNames = {"user_id", "repository_id"})
})
public class Subscription {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @ManyToOne(fetch = FetchType.EAGER, optional = false)
    @JoinColumn(name = "repository_id", nullable = false)
    private Repository repository;

    @Column(name = "include_releases", nullable = false)
    private boolean includeReleases = true;

    @Column(name = "include_prs", nullable = false)
    private boolean includePrs = true;

    @Column(name = "include_issues", nullable = false)
    private boolean includeIssues = false;

    @Column(name = "include_security", nullable = false)
    private boolean includeSecurity = true;

    @Column(name = "is_paused", nullable = false)
    private boolean isPaused = false;

    @Column(name = "topic_filter", columnDefinition = "TEXT")
    private String topicFilter;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt = Instant.now();

    public Long getId() {
        return id;
    }

    public User getUser() {
        return user;
    }

    public void setUser(User user) {
        this.user = user;
    }

    public Repository getRepository() {
        return repository;
    }

    public void setRepository(Repository repository) {
        this.repository = repository;
    }

    public boolean isIncludeReleases() {
        return includeReleases;
    }

    public void setIncludeReleases(boolean includeReleases) {
        this.includeReleases = includeReleases;
    }

    public boolean isIncludePrs() {
        return includePrs;
    }

    public void setIncludePrs(boolean includePrs) {
        this.includePrs = includePrs;
    }

    public boolean isIncludeIssues() {
        return includeIssues;
    }

    public void setIncludeIssues(boolean includeIssues) {
        this.includeIssues = includeIssues;
    }

    public boolean isIncludeSecurity() {
        return includeSecurity;
    }

    public void setIncludeSecurity(boolean includeSecurity) {
        this.includeSecurity = includeSecurity;
    }

    public boolean isPaused() {
        return isPaused;
    }

    public void setPaused(boolean paused) {
        isPaused = paused;
    }

    public String getTopicFilter() {
        return topicFilter;
    }

    public void setTopicFilter(String topicFilter) {
        this.topicFilter = topicFilter;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }
}
