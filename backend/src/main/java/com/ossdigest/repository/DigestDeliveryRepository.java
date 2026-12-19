package com.ossdigest.repository;

import com.ossdigest.model.DigestDelivery;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.Instant;
import java.util.Collection;

public interface DigestDeliveryRepository extends JpaRepository<DigestDelivery, Long> {
    boolean existsByUserIdAndChannelAndPeriodStartAndStatusIn(
            Long userId,
            DigestDelivery.Channel channel,
            Instant periodStart,
            Collection<DigestDelivery.Status> statuses
    );
}
