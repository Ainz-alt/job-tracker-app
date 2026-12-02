package com.vivek.job_tracker;

import jakarta.validation.constraints.NotBlank;
import java.time.LocalDate;

public record JobApplicationRequest(
        @NotBlank String company,
        @NotBlank String role,
        String jobUrl,
        String location,
        String salaryRange,
        ApplicationStatus status,
        LocalDate appliedOn,
        String notes) {
}