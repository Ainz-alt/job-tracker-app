package com.vivek.job_tracker;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface JobApplicationRepository extends JpaRepository<JobApplication, Long> {

    /** Direct update so starring does not bump updatedAt (@UpdateTimestamp). */
    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("update JobApplication a set a.starred = :starred where a.id = :id")
    int setStarred(@Param("id") Long id, @Param("starred") boolean starred);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("update JobApplication a set a.starred = :starred where a.id in :ids")
    int setStarred(@Param("ids") java.util.Collection<Long> ids, @Param("starred") boolean starred);
}
