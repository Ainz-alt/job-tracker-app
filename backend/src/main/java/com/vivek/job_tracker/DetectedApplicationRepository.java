package com.vivek.job_tracker;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface DetectedApplicationRepository extends JpaRepository<DetectedApplication, Long> {

    boolean existsByGmailMessageId(String gmailMessageId);

    /** Use with state IGNORED: true only for real confirmations, not rejections etc. */
    boolean existsByGmailMessageIdAndStateNot(String gmailMessageId, DetectedApplication.State state);

    List<DetectedApplication> findByStateOrderByAppliedOnDesc(DetectedApplication.State state);
}
