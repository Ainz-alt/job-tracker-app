package com.vivek.job_tracker;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.UpdateTimestamp;

import java.time.Instant;
import java.time.LocalDate;

@Entity
@Table(name = "job_application")
@Getter @Setter @NoArgsConstructor
public class JobApplication {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    /** Owner; every query filters on it. */
    @Column(name = "user_id", updatable = false)
    private Long userId;

    @Column(nullable = false)
    private String company;

    @Column(nullable = false)
    private String role;

    private String jobUrl;
    private String location;
    private String salaryRange;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private ApplicationStatus status = ApplicationStatus.WISHLIST;

    private LocalDate appliedOn;

    /** What happens next, e.g. "Technical interview", and when. */
    @Column(length = 200)
    private String nextStep;
    private Instant nextStepAt;

    /** Date the user wants to be reminded to follow up. */
    private LocalDate followUpOn;

    /** Recruiter or hiring contact for this job. */
    @Column(length = 200)
    private String contactName;
    @Column(length = 320)
    private String contactEmail;
    @Column(length = 50)
    private String contactPhone;
    /** e.g. their LinkedIn profile */
    @Column(length = 500)
    private String contactUrl;

    /** Which resume was sent, e.g. "Backend v3". */
    @Column(length = 100)
    private String resumeVersion;

    @Column(columnDefinition = "TEXT")
    private String notes;

    /** Bookmarked by the user; not part of the edit form, so PUT leaves it alone. */
    @Column(nullable = false)
    private boolean starred = false;

    @CreationTimestamp
    private Instant createdAt;

    @UpdateTimestamp
    private Instant updatedAt;
}