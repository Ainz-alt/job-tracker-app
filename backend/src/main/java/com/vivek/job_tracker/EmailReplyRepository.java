package com.vivek.job_tracker;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.transaction.annotation.Transactional;

public interface EmailReplyRepository extends JpaRepository<EmailReply, Long> {

    List<EmailReply> findByApplicationIdOrderByReceivedAtDesc(Long applicationId);

    boolean existsByApplicationIdAndGmailMessageId(Long applicationId, String gmailMessageId);

    interface UnreadCount {
        Long getApplicationId();
        Long getCount();
    }

    interface FirstReply {
        Long getApplicationId();
        java.time.Instant getFirstAt();
    }

    @Query("select r.applicationId as applicationId, min(r.receivedAt) as firstAt "
            + "from EmailReply r group by r.applicationId")
    List<FirstReply> firstReplyByApplication();

    @Query("select r.applicationId as applicationId, count(r) as count "
            + "from EmailReply r where r.seen = false group by r.applicationId")
    List<UnreadCount> countUnreadByApplication();

    @Transactional
    @Modifying
    @Query("update EmailReply r set r.seen = true where r.applicationId = :id and r.seen = false")
    int markSeen(@Param("id") Long applicationId);

    /** Confirmation emails stored as replies before confirmations were recognized. */
    @Transactional
    @Modifying
    @Query("delete from EmailReply r where r.gmailMessageId in "
            + "(select d.gmailMessageId from DetectedApplication d "
            + "where d.state <> com.vivek.job_tracker.DetectedApplication.State.IGNORED)")
    int deleteKnownConfirmations();
}
