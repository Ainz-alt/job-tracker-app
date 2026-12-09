package com.vivek.job_tracker;

import java.time.Instant;

public record StatusHistoryResponse(
        Long id,
        ApplicationStatus fromStatus,
        ApplicationStatus toStatus,
        String source,
        Instant changedAt) {

    public static StatusHistoryResponse from(Statushistory h) {
        return new StatusHistoryResponse(h.getId(), h.getFromStatus(), h.getToStatus(),
                h.getSource(), h.getChangedAt());
    }
}