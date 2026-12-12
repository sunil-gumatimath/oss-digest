package com.ossdigest.repository;

import com.ossdigest.model.DigestDelivery;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.Instant;
import java.util.Collection;
import java.util.List;

public interface DigestDeliveryRepository extends JpaRepository<DigestDelivery, Long> {
    boolean existsByUserIdAndChannelAndPeriodStart(
            Long userId,
            DigestDelivery.Channel channel,
            Instant periodStart
    );

    boolean existsByUserIdAndChannelAndPeriodStartAndStatusIn(
            Long userId,
            DigestDelivery.Channel channel,
            Instant periodStart,
            Collection<DigestDelivery.Status> statuses
    );

    List<DigestDelivery> findByUserIdOrderBySentAtDesc(Long userId);
}
