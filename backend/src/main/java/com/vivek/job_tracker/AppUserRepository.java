package com.vivek.job_tracker;

import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface AppUserRepository extends JpaRepository<AppUser, Long> {

    Optional<AppUser> findByGoogleSub(String googleSub);

    /** Jobs and suggestions saved before accounts existed. */
    @Modifying
    @Query(value = "update job_application set user_id = :userId where user_id is null", nativeQuery = true)
    int adoptOrphanApplications(@Param("userId") Long userId);

    @Modifying
    @Query(value = "update detected_application set user_id = :userId where user_id is null", nativeQuery = true)
    int adoptOrphanDetected(@Param("userId") Long userId);
}
