package com.ossdigest.repository;

import com.ossdigest.model.RepoSummary;
import com.ossdigest.model.SubscriptionSummary;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface SubscriptionSummaryRepository extends JpaRepository<SubscriptionSummary, Long> {
    Optional<SubscriptionSummary> findBySubscriptionIdAndPeriodTypeAndPeriodStart(
            Long subscriptionId,
            RepoSummary.PeriodType periodType,
            Instant periodStart
    );

    List<SubscriptionSummary> findBySubscriptionIdInOrderByPeriodStartDesc(Collection<Long> subscriptionIds);

    void deleteBySubscriptionId(Long subscriptionId);
}
