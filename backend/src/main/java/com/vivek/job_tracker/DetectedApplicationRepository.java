package com.vivek.job_tracker;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface DetectedApplicationRepository extends JpaRepository<DetectedApplication, Long> {

    boolean existsByUserIdAndGmailMessageId(Long userId, String gmailMessageId);

    /** Use with state IGNORED: true only for real confirmations, not rejections etc. */
    boolean existsByUserIdAndGmailMessageIdAndStateNot(Long userId, String gmailMessageId,
                                                       DetectedApplication.State state);

    List<DetectedApplication> findByUserIdAndStateOrderByAppliedOnDesc(Long userId, DetectedApplication.State state);

    Optional<DetectedApplication> findByIdAndUserId(Long id, Long userId);
}
