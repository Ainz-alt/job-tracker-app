package com.vivek.job_tracker;

import jakarta.validation.constraints.Email;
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
        LocalDate followUpOn,
        @Size(max = 200) String contactName,
        @Email @Size(max = 320) String contactEmail,
        @Size(max = 50) String contactPhone,
        @Size(max = 500) String contactUrl,
        @Size(max = 100) String resumeVersion) {
}