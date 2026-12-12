package com.ossdigest.repository;

import com.ossdigest.model.Repository;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface RepositoryRepository extends JpaRepository<Repository, Long> {
    Optional<Repository> findByFullNameIgnoreCase(String fullName);
}
