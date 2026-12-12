package com.ossdigest.repository;

import com.ossdigest.model.Repository;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.List;
import java.util.Optional;

public interface RepositoryRepository extends JpaRepository<Repository, Long> {
    Optional<Repository> findByFullNameIgnoreCase(String fullName);

    @Query("select distinct s.repository from Subscription s")
    List<Repository> findDistinctSubscribedRepositories();
}
