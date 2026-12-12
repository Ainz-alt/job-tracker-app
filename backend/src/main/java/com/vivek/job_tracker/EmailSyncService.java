package com.vivek.job_tracker;

import com.google.api.client.auth.oauth2.Credential;
import com.google.api.services.gmail.Gmail;
import com.google.api.services.gmail.model.ListMessagesResponse;
import com.google.api.services.gmail.model.Message;
import com.google.api.services.gmail.model.MessagePartHeader;
import java.io.IOException;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

/**
 * Finds Gmail messages that look like replies about tracked applications.
 * Only stores them: it never changes an application's status.
 */
@Service
public class EmailSyncService {

    private static final Logger log = LoggerFactory.getLogger(EmailSyncService.class);
    private static final long MAX_PER_APPLICATION = 25;

    private final GmailAuthService auth;
    private final JobApplicationRepository applications;
    private final EmailReplyRepository replies;
    private final ApplicationImportService importer;

    private volatile Instant lastCheckedAt;
    private volatile String lastError;

    /** replies: new recruiter replies; applications: new "you applied" suggestions. */
    public record CheckResult(int replies, int applications) {}

    public EmailSyncService(GmailAuthService auth, JobApplicationRepository applications,
                            EmailReplyRepository replies, ApplicationImportService importer) {
        this.auth = auth;
        this.applications = applications;
        this.replies = replies;
        this.importer = importer;
    }

    public EmailStatusResponse status() {
        return new EmailStatusResponse(auth.isConfigured(), auth.isConnected(),
                lastCheckedAt, lastError);
    }

    @Scheduled(initialDelayString = "PT1M", fixedDelayString = "${email.poll-interval}")
    public void scheduledCheck() {
        if (!auth.isConnected()) return;
        try {
            CheckResult r = check();
            if (r.replies() > 0 || r.applications() > 0) {
                log.info("Email check: {} new replies, {} new applications found",
                        r.replies(), r.applications());
            }
        } catch (IOException e) {
            log.warn("Scheduled email check failed: {}", e.getMessage());
        }
    }

    /** Runs one sync: confirmations first, so they are not mistaken for replies. */
    public synchronized CheckResult check() throws IOException {
        Credential credential = auth.credential();
        if (credential == null) {
            throw new IllegalStateException("Gmail is not connected");
        }
        Gmail gmail = auth.gmail(credential);
        try {
            int found = importer.scan(gmail);
            replies.deleteKnownConfirmations();
            int added = 0;
            for (JobApplication a : applications.findAll()) {
                if (a.getStatus() == ApplicationStatus.WISHLIST) continue;
                added += syncApplication(gmail, a);
            }
            lastCheckedAt = Instant.now();
            lastError = null;
            return new CheckResult(added, found);
        } catch (IOException e) {
            lastError = e.getMessage();
            throw e;
        }
    }

    private int syncApplication(Gmail gmail, JobApplication a) throws IOException {
        ListMessagesResponse result = gmail.users().messages().list("me")
                .setQ(query(a))
                .setMaxResults(MAX_PER_APPLICATION)
                .execute();
        if (result.getMessages() == null) return 0;

        int added = 0;
        for (Message ref : result.getMessages()) {
            if (replies.existsByApplicationIdAndGmailMessageId(a.getId(), ref.getId())) continue;
            if (importer.isKnownConfirmation(ref.getId())) continue;

            Message m = gmail.users().messages().get("me", ref.getId())
                    .setFormat("metadata")
                    .setMetadataHeaders(List.of("From", "Subject"))
                    .execute();
            // An older confirmation outside the import window: still not a reply.
            if (ApplicationEmailParser.isConfirmation(header(m, "Subject"), m.getSnippet())) continue;

            EmailReply r = new EmailReply();
            r.setApplicationId(a.getId());
            r.setGmailMessageId(m.getId());
            r.setGmailThreadId(m.getThreadId());
            r.setFromAddress(truncate(header(m, "From"), 320));
            r.setSubject(truncate(header(m, "Subject"), 500));
            r.setSnippet(m.getSnippet());
            r.setReceivedAt(Instant.ofEpochMilli(m.getInternalDate()));
            try {
                replies.save(r);
                added++;
            } catch (DataIntegrityViolationException e) {
                // application deleted mid-sync, or a duplicate: skip it
            }
        }
        return added;
    }

    /** Messages since the application date whose sender or subject names the company, or from the contact. */
    static String query(JobApplication a) {
        LocalDate since = a.getAppliedOn() != null
                ? a.getAppliedOn()
                : LocalDate.ofInstant(a.getCreatedAt(), ZoneId.systemDefault());
        long after = since.minusDays(1).atStartOfDay(ZoneId.systemDefault()).toEpochSecond();
        String company = a.getCompany().replace("\"", "").trim();
        // Only characters an email address can have, so it can't change the query's meaning.
        String contact = a.getContactEmail() == null ? ""
                : a.getContactEmail().replaceAll("[^A-Za-z0-9._%+@-]", "");
        return "{from:\"" + company + "\" subject:\"" + company + "\""
                + (contact.contains("@") ? " from:" + contact : "") + "}"
                + " after:" + after
                + " -from:me -category:promotions -category:social -category:forums";
    }

    private static String header(Message m, String name) {
        if (m.getPayload() == null || m.getPayload().getHeaders() == null) return null;
        return m.getPayload().getHeaders().stream()
                .filter(h -> name.equalsIgnoreCase(h.getName()))
                .map(MessagePartHeader::getValue)
                .findFirst().orElse(null);
    }

    private static String truncate(String s, int max) {
        return s == null || s.length() <= max ? s : s.substring(0, max);
    }
}
