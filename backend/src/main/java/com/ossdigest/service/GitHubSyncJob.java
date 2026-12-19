package com.ossdigest.service;

import net.javacrumbs.shedlock.spring.annotation.SchedulerLock;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.slf4j.MDC;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.util.UUID;

@Component
public class GitHubSyncJob {

    private static final Logger log = LoggerFactory.getLogger(GitHubSyncJob.class);

    private final GitHubSyncService syncService;

    public GitHubSyncJob(GitHubSyncService syncService) {
        this.syncService = syncService;
    }

    @Scheduled(
            fixedDelayString = "${app.sync.interval-ms:900000}",
            initialDelayString = "${app.sync.initial-delay-ms:30000}"
    )
    @SchedulerLock(name = "githubSyncJob", lockAtLeastFor = "1m", lockAtMostFor = "10m")
    public void run() {
        MDC.put("jobRunId", "sync-" + UUID.randomUUID().toString().substring(0, 8));
        try {
            var summary = syncService.syncAllRepositories();
            log.info("GitHub sync finished: repos={}, newEvents={}, rateLimited={}",
                    summary.reposProcessed(), summary.newEventsCount(), summary.rateLimited());
        } finally {
            MDC.remove("jobRunId");
        }
    }
}
