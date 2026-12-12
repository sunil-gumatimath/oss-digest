package com.ossdigest.repository;

import com.ossdigest.model.Subscription;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface SubscriptionRepository extends JpaRepository<Subscription, Long> {
    List<Subscription> findByUserIdOrderByCreatedAtDesc(Long userId);
    Optional<Subscription> findByIdAndUserId(Long id, Long userId);
    Optional<Subscription> findByUserIdAndRepositoryId(Long userId, Long repositoryId);
}
