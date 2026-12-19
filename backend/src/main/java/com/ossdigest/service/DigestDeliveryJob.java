package com.ossdigest.service;

import net.javacrumbs.shedlock.spring.annotation.SchedulerLock;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.slf4j.MDC;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.util.UUID;

@Component
public class DigestDeliveryJob {

    private static final Logger log = LoggerFactory.getLogger(DigestDeliveryJob.class);

    private final DigestDeliveryService deliveryService;

    public DigestDeliveryJob(DigestDeliveryService deliveryService) {
        this.deliveryService = deliveryService;
    }

    @Scheduled(cron = "${app.delivery.cron:0 0 * * * *}")
    @SchedulerLock(name = "digestDeliveryJob", lockAtLeastFor = "1m", lockAtMostFor = "15m")
    public void run() {
        MDC.put("jobRunId", "delivery-" + UUID.randomUUID().toString().substring(0, 8));
        try {
            var summary = deliveryService.deliverDueDigests();
            log.info("Digest delivery finished: usersChecked={}, emailsSent={}, telegramSent={}, failures={}",
                    summary.usersChecked(), summary.emailsSent(), summary.telegramSent(), summary.failures());
        } finally {
            MDC.remove("jobRunId");
        }
    }
}
