package com.vivek.job_tracker;

import jakarta.persistence.*;
import java.time.Instant;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.CreationTimestamp;

/** A Gmail message that looks like a reply about one job application. */
@Entity
@Table(name = "email_reply")
@Getter @Setter @NoArgsConstructor
public class EmailReply {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private Long applicationId;

    @Column(nullable = false)
    private String gmailMessageId;

    @Column(nullable = false)
    private String gmailThreadId;

    private String fromAddress;
    private String subject;

    @Column(columnDefinition = "TEXT")
    private String snippet;

    @Column(nullable = false)
    private Instant receivedAt;

    @Column(nullable = false)
    private boolean seen = false;

    @CreationTimestamp
    private Instant createdAt;
}
