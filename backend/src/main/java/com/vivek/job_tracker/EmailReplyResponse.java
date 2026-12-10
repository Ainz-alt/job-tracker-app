package com.vivek.job_tracker;

import java.time.Instant;

public record EmailReplyResponse(
        Long id,
        String fromAddress,
        String subject,
        String snippet,
        Instant receivedAt,
        boolean seen,
        String gmailUrl) {

    public static EmailReplyResponse from(EmailReply r) {
        return new EmailReplyResponse(r.getId(), r.getFromAddress(), r.getSubject(),
                r.getSnippet(), r.getReceivedAt(), r.isSeen(),
                "https://mail.google.com/mail/u/0/#all/" + r.getGmailThreadId());
    }
}
