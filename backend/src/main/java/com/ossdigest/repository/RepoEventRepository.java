package com.ossdigest.repository;

import com.ossdigest.model.RepoEvent;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.Instant;
import java.util.List;

public interface RepoEventRepository extends JpaRepository<RepoEvent, Long> {
    boolean existsByRepositoryIdAndEventTypeAndExternalId(
            Long repositoryId,
            RepoEvent.EventType eventType,
            String externalId
    );

    List<RepoEvent> findByRepositoryIdOrderByPublishedAtDesc(Long repositoryId);

    List<RepoEvent> findByRepositoryIdAndPublishedAtAfterOrderByPublishedAtDesc(
            Long repositoryId,
            Instant after
    );

    List<RepoEvent> findByRepositoryIdAndPublishedAtGreaterThanEqualAndPublishedAtLessThanOrderByPublishedAtDesc(
            Long repositoryId,
            Instant startInclusive,
            Instant endExclusive
    );
}
