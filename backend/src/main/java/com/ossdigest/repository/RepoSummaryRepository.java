package com.ossdigest.repository;

import com.ossdigest.model.RepoSummary;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface RepoSummaryRepository extends JpaRepository<RepoSummary, Long> {
    Optional<RepoSummary> findByRepositoryIdAndPeriodTypeAndPeriodStart(
            Long repositoryId,
            RepoSummary.PeriodType periodType,
            Instant periodStart
    );

    List<RepoSummary> findByRepositoryIdInOrderByPeriodStartDesc(Collection<Long> repositoryIds);
}
