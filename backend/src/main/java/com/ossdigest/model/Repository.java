package com.ossdigest.model;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "repositories", uniqueConstraints = {
        @UniqueConstraint(columnNames = {"owner", "name"})
})
public class Repository {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 100)
    private String owner;

    @Column(nullable = false, length = 100)
    private String name;

    @Column(name = "full_name", nullable = false, unique = true, length = 200)
    private String fullName;

    @Column(name = "etag_releases", length = 255)
    private String etagReleases;

    @Column(name = "etag_issues", length = 255)
    private String etagIssues;

    @Column(name = "etag_prs", length = 255)
    private String etagPrs;

    @Column(name = "etag_security", length = 255)
    private String etagSecurity;

    @Column(name = "last_synced_at")
    private Instant lastSyncedAt;

    public Long getId() {
        return id;
    }

    public String getOwner() {
        return owner;
    }

    public void setOwner(String owner) {
        this.owner = owner;
    }

    public String getName() {
        return name;
    }

    public void setName(String name) {
        this.name = name;
    }

    public String getFullName() {
        return fullName;
    }

    public void setFullName(String fullName) {
        this.fullName = fullName;
    }

    public String getEtagReleases() {
        return etagReleases;
    }

    public void setEtagReleases(String etagReleases) {
        this.etagReleases = etagReleases;
    }

    public String getEtagIssues() {
        return etagIssues;
    }

    public void setEtagIssues(String etagIssues) {
        this.etagIssues = etagIssues;
    }

    public String getEtagPrs() {
        return etagPrs;
    }

    public void setEtagPrs(String etagPrs) {
        this.etagPrs = etagPrs;
    }

    public String getEtagSecurity() {
        return etagSecurity;
    }

    public void setEtagSecurity(String etagSecurity) {
        this.etagSecurity = etagSecurity;
    }

    public Instant getLastSyncedAt() {
        return lastSyncedAt;
    }

    public void setLastSyncedAt(Instant lastSyncedAt) {
        this.lastSyncedAt = lastSyncedAt;
    }
}
