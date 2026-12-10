package com.vivek.job_tracker;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;

/** What the user confirmed (possibly edited) when adding a detected application. */
public record AddDetectedRequest(
        @NotBlank @Size(max = 150) String company,
        @NotBlank @Size(max = 150) String role,
        LocalDate appliedOn) {
}
