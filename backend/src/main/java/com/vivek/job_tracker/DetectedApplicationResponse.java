package com.vivek.job_tracker;

import java.time.LocalDate;

public record DetectedApplicationResponse(
        Long id,
        String company,
        String role,
        String site,
        LocalDate appliedOn,
        String subject,
        String fromAddress,
        String gmailUrl) {

    public static DetectedApplicationResponse from(DetectedApplication d) {
        return new DetectedApplicationResponse(d.getId(), d.getCompany(), d.getRole(), d.getSite(),
                d.getAppliedOn(), d.getSubject(), d.getFromAddress(),
                "https://mail.google.com/mail/u/0/#all/" + d.getGmailThreadId());
    }
}
