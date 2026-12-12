package com.vivek.job_tracker;

import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import java.util.List;

/** One action applied to several applications at once, from the list's selection. */
public record BulkRequest(
        @NotEmpty List<Long> ids,
        @NotNull Action action,
        /** Target status, for STATUS only. */
        ApplicationStatus status) {

    public enum Action {
        STATUS,
        /** Moved to REJECTED but recorded as "no reply", so stats don't count it as a response. */
        GHOSTED,
        STAR,
        UNSTAR,
        DELETE
    }
}
