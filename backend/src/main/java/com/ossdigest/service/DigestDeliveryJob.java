package com.ossdigest.service;

import net.javacrumbs.shedlock.spring.annotation.SchedulerLock;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
public class DigestDeliveryJob {

    private final DigestDeliveryService deliveryService;

    public DigestDeliveryJob(DigestDeliveryService deliveryService) {
        this.deliveryService = deliveryService;
    }

    @Scheduled(cron = "${app.delivery.cron:0 0 * * * *}")
    @SchedulerLock(name = "digestDeliveryJob", lockAtLeastFor = "1m", lockAtMostFor = "15m")
    public void run() {
        deliveryService.deliverDueDigests();
    }
}
