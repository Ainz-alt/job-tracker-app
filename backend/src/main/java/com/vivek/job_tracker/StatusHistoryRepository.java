package com.vivek.job_tracker;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface StatusHistoryRepository extends JpaRepository<Statushistory, Long> {
    List<Statushistory> findByApplicationIdOrderByChangedAtDesc(Long applicationId);
}