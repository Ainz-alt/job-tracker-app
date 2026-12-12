package com.vivek.job_tracker;

import com.google.api.services.gmail.Gmail;
import com.google.api.services.gmail.model.ListMessagesResponse;
import com.google.api.services.gmail.model.Message;
import com.google.api.services.gmail.model.MessagePartHeader;
import java.io.IOException;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.Optional;
import java.util.stream.Collectors;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

/**
 * Finds "you applied" confirmation emails and offers them as applications to add.
 * Nothing reaches the board until the user clicks Add.
 */
@Service
public class ApplicationImportService {

    private static final int MAX_MESSAGES_PER_SCAN = 200;

    private final DetectedApplicationRepository detected;
    private final JobApplicationService applications;
    private final int lookbackDays;

    public ApplicationImportService(DetectedApplicationRepository detected,
                                    JobApplicationService applications,
                                    @Value("${email.import-lookback-days}") int lookbackDays) {
        this.detected = detected;
        this.applications = applications;
        this.lookbackDays = lookbackDays;
    }

    /** Scans recent mail; returns how many new suggestions were found. */
    public int scan(Long userId, Gmail gmail) throws IOException {
        int found = 0;
        int seen = 0;
        String pageToken = null;
        do {
            ListMessagesResponse page = gmail.users().messages().list("me")
                    .setQ(query())
                    .setMaxResults(100L)
                    .setPageToken(pageToken)
                    .execute();
            if (page.getMessages() == null) break;
            for (Message ref : page.getMessages()) {
                if (++seen > MAX_MESSAGES_PER_SCAN) return found;
                if (detected.existsByUserIdAndGmailMessageId(userId, ref.getId())) continue;
                if (store(userId, fetch(gmail, ref.getId()))) found++;
            }
            pageToken = page.getNextPageToken();
        } while (pageToken != null);
        return found;
    }

    /**
     * True if the message is a known "you applied" confirmation. IGNORED messages
     * (often rejections that start "thank you for applying") are real replies.
     */
    public boolean isKnownConfirmation(Long userId, String gmailMessageId) {
        return detected.existsByUserIdAndGmailMessageIdAndStateNot(userId, gmailMessageId,
                DetectedApplication.State.IGNORED);
    }

    @Transactional(readOnly = true)
    public List<DetectedApplicationResponse> pending(Long userId) {
        return detected.findByUserIdAndStateOrderByAppliedOnDesc(userId, DetectedApplication.State.PENDING)
                .stream().map(DetectedApplicationResponse::from).toList();
    }

    @Transactional
    public JobApplicationResponse add(Long userId, Long id, AddDetectedRequest req) {
        DetectedApplication d = findPending(userId, id);
        LocalDate appliedOn = req.appliedOn() != null ? req.appliedOn() : d.getAppliedOn();
        String notes = d.getSubject() == null ? "Added from email"
                : "Added from email: " + d.getSubject();
        JobApplicationResponse created = applications.create(userId, new JobApplicationRequest(
                req.company().trim(), req.role().trim(), null, null, null,
                ApplicationStatus.APPLIED, appliedOn, notes, null, null, null,
                null, null, null, null, null), "EMAIL");
        d.setState(DetectedApplication.State.ADDED);
        d.setApplicationId(created.id());
        return created;
    }

    @Transactional
    public void dismiss(Long userId, Long id) {
        findPending(userId, id).setState(DetectedApplication.State.DISMISSED);
    }

    String query() {
        long after = LocalDate.now().minusDays(lookbackDays)
                .atStartOfDay(ZoneId.systemDefault()).toEpochSecond();
        String phrases = ApplicationEmailParser.SEARCH_PHRASES.stream()
                .map(p -> "\"" + p + "\"")
                .collect(Collectors.joining(" OR ", "(", ")"));
        return phrases + " after:" + after + " -from:me";
    }

    private Message fetch(Gmail gmail, String messageId) throws IOException {
        return gmail.users().messages().get("me", messageId)
                .setFormat("metadata")
                .setMetadataHeaders(List.of("From", "Subject"))
                .execute();
    }

    /** Saves the message as PENDING or IGNORED; returns true for a new suggestion. */
    private boolean store(Long userId, Message m) {
        String from = header(m, "From");
        String subject = header(m, "Subject");
        Optional<ApplicationEmailParser.Parsed> parsed =
                ApplicationEmailParser.parse(from, subject, m.getSnippet());

        DetectedApplication d = new DetectedApplication();
        d.setUserId(userId);
        d.setGmailMessageId(m.getId());
        d.setGmailThreadId(m.getThreadId());
        d.setSubject(truncate(subject, 500));
        d.setFromAddress(truncate(from, 320));
        d.setAppliedOn(LocalDate.ofInstant(Instant.ofEpochMilli(m.getInternalDate()),
                ZoneId.systemDefault()));
        parsed.ifPresentOrElse(p -> {
            d.setCompany(truncate(p.company(), 150));
            d.setRole(truncate(p.role(), 150));
            d.setSite(p.site());
        }, () -> d.setState(DetectedApplication.State.IGNORED));
        try {
            detected.save(d);
        } catch (DataIntegrityViolationException e) {
            return false; // stored by a concurrent scan
        }
        return parsed.isPresent();
    }

    private DetectedApplication findPending(Long userId, Long id) {
        DetectedApplication d = detected.findByIdAndUserId(id, userId).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.NOT_FOUND, "Suggestion " + id + " not found"));
        if (d.getState() != DetectedApplication.State.PENDING) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Suggestion " + id + " already handled");
        }
        return d;
    }

    static String header(Message m, String name) {
        if (m.getPayload() == null || m.getPayload().getHeaders() == null) return null;
        return m.getPayload().getHeaders().stream()
                .filter(h -> name.equalsIgnoreCase(h.getName()))
                .map(MessagePartHeader::getValue)
                .findFirst().orElse(null);
    }

    static String truncate(String s, int max) {
        return s == null || s.length() <= max ? s : s.substring(0, max);
    }
}
