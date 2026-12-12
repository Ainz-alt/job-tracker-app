package com.vivek.job_tracker;

import jakarta.persistence.*;
import java.time.Instant;
import java.time.LocalDate;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.CreationTimestamp;

/** A Gmail message that looks like "you applied to X", awaiting the user's decision. */
@Entity
@Table(name = "detected_application")
@Getter @Setter @NoArgsConstructor
public class DetectedApplication {

    public enum State {
        PENDING,   // shown to the user
        ADDED,     // turned into a job application
        DISMISSED, // user said no
        IGNORED    // matched the search but is not a confirmation (e.g. a rejection)
    }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    /** Whose mailbox it was found in. */
    @Column(name = "user_id", updatable = false)
    private Long userId;

    @Column(nullable = false, unique = true)
    private String gmailMessageId;

    @Column(nullable = false)
    private String gmailThreadId;

    private String company;
    private String role;
    private String site;

    @Column(nullable = false)
    private LocalDate appliedOn;

    private String subject;
    private String fromAddress;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private State state = State.PENDING;

    private Long applicationId;

    @CreationTimestamp
    private Instant createdAt;
}
