package com.vivek.job_tracker;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

/** Always query by owner: findById and findAll would cross users. */
public interface JobApplicationRepository extends JpaRepository<JobApplication, Long> {

    List<JobApplication> findByUserId(Long userId, Sort sort);

    List<JobApplication> findByUserId(Long userId);

    Optional<JobApplication> findByIdAndUserId(Long id, Long userId);

    List<JobApplication> findByUserIdAndIdIn(Long userId, Collection<Long> ids);

    boolean existsByIdAndUserId(Long id, Long userId);

    /** Direct update so starring does not bump updatedAt (@UpdateTimestamp). Ids must be checked first. */
    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("update JobApplication a set a.starred = :starred where a.id in :ids and a.userId = :userId")
    int setStarred(@Param("userId") Long userId, @Param("ids") Collection<Long> ids,
                   @Param("starred") boolean starred);
}
