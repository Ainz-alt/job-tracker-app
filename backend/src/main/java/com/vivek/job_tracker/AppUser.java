package com.vivek.job_tracker;

import jakarta.persistence.*;
import java.time.Instant;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.CreationTimestamp;

/** Someone who signed in with Google. Owns their jobs, email suggestions and Gmail connection. */
@Entity
@Table(name = "app_user")
@Getter @Setter @NoArgsConstructor
public class AppUser {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    /** Google's stable account id ("sub" claim); email can change, this can't. */
    @Column(nullable = false, unique = true, updatable = false)
    private String googleSub;

    @Column(nullable = false, length = 320)
    private String email;

    @Column(length = 200)
    private String name;

    @Column(length = 1000)
    private String pictureUrl;

    @CreationTimestamp
    private Instant createdAt;

    private Instant lastLoginAt;
    private Instant gmailLastCheckedAt;

    @Column(length = 500)
    private String gmailLastError;
}
