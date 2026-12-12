package com.vivek.job_tracker;

import java.time.Instant;
import java.time.LocalDate;

public record JobApplicationResponse(
        Long id,
        String company,
        String role,
        String jobUrl,
        String location,
        String salaryRange,
        ApplicationStatus status,
        LocalDate appliedOn,
        String notes,
        String nextStep,
        Instant nextStepAt,
        LocalDate followUpOn,
        boolean starred,
        Instant createdAt,
        Instant updatedAt) {

    public static JobApplicationResponse from(JobApplication a) {
        return new JobApplicationResponse(a.getId(), a.getCompany(), a.getRole(),
                a.getJobUrl(), a.getLocation(), a.getSalaryRange(), a.getStatus(),
                a.getAppliedOn(), a.getNotes(), a.getNextStep(), a.getNextStepAt(),
                a.getFollowUpOn(), a.isStarred(), a.getCreatedAt(), a.getUpdatedAt());
    }
}