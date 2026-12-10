package com.vivek.job_tracker;

import java.time.Instant;

/**
 * configured: the Google OAuth client file exists on disk.
 * connected: a Gmail account has been authorized.
 */
public record EmailStatusResponse(
        boolean configured,
        boolean connected,
        Instant lastCheckedAt,
        String lastError) {
}
