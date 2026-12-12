package com.vivek.job_tracker;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface StatusHistoryRepository extends JpaRepository<Statushistory, Long> {

    List<Statushistory> findByApplicationIdOrderByChangedAtDesc(Long applicationId);

    @Query("select h from Statushistory h where h.applicationId in "
            + "(select a.id from JobApplication a where a.userId = :userId)")
    List<Statushistory> findByUserId(@Param("userId") Long userId);
}
