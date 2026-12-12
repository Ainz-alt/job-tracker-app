package com.vivek.job_tracker;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.time.LocalDate;

public record JobApplicationRequest(
        @NotBlank String company,
        @NotBlank String role,
        String jobUrl,
        String location,
        String salaryRange,
        ApplicationStatus status,
        LocalDate appliedOn,
        String notes,
        @Size(max = 200) String nextStep,
        Instant nextStepAt,
        LocalDate followUpOn) {
}