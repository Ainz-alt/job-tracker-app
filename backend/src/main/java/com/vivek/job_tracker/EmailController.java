package com.vivek.job_tracker;

import jakarta.validation.Valid;
import java.io.IOException;
import java.net.URI;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

/** Gmail connection, replies and "you applied" suggestions, all for the signed-in user. */
@RestController
@RequestMapping("/api")
public class EmailController {

    private static final Logger log = LoggerFactory.getLogger(EmailController.class);

    private final GmailAuthService auth;
    private final EmailSyncService sync;
    private final EmailReplyRepository replies;
    private final JobApplicationRepository applications;
    private final ApplicationImportService importer;
    private final CurrentUser user;
    private final String baseUrl;

    public EmailController(GmailAuthService auth, EmailSyncService sync,
                           EmailReplyRepository replies, JobApplicationRepository applications,
                           ApplicationImportService importer, CurrentUser user,
                           @Value("${app.base-url}") String baseUrl) {
        this.auth = auth;
        this.sync = sync;
        this.replies = replies;
        this.applications = applications;
        this.importer = importer;
        this.user = user;
        this.baseUrl = baseUrl;
    }

    @GetMapping("/email/status")
    public EmailStatusResponse status() {
        return sync.status(user.id());
    }

    /** Opened in the browser: sends the user to Google's consent screen. */
    @GetMapping("/email/connect")
    public ResponseEntity<Void> connect() throws IOException {
        if (!auth.isConfigured()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Google OAuth client is not configured");
        }
        return redirect(auth.authorizationUrl(user.id()));
    }

    /** Google redirects here after consent; the session says who it is for. */
    @GetMapping("/email/oauth2callback")
    public ResponseEntity<Void> callback(@RequestParam(required = false) String code,
                                         @RequestParam(required = false) String state,
                                         @RequestParam(required = false) String error) {
        if (error != null || code == null) {
            return redirect(baseUrl + "/?gmail=denied");
        }
        try {
            auth.handleCallback(user.id(), code, state);
            return redirect(baseUrl + "/?gmail=connected");
        } catch (IOException | IllegalStateException e) {
            log.warn("Gmail OAuth callback failed: {}", e.getMessage());
            return redirect(baseUrl + "/?gmail=error");
        }
    }

    @DeleteMapping("/email/connection")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void disconnect() throws IOException {
        auth.disconnect(user.id());
    }

    @PostMapping("/email/check")
    public EmailSyncService.CheckResult check() {
        try {
            return sync.check(user.id());
        } catch (IllegalStateException e) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, e.getMessage());
        } catch (IOException e) {
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY,
                    "Gmail check failed: " + e.getMessage());
        }
    }

    /** applicationId -> number of unseen replies. */
    @GetMapping("/email/unread")
    public Map<Long, Long> unread() {
        return replies.countUnreadByApplication(user.id()).stream()
                .collect(Collectors.toMap(EmailReplyRepository.UnreadCount::getApplicationId,
                        EmailReplyRepository.UnreadCount::getCount));
    }

    /** Applications found in confirmation emails, waiting for Add or Dismiss. */
    @GetMapping("/email/detected")
    public List<DetectedApplicationResponse> detected() {
        return importer.pending(user.id());
    }

    @PostMapping("/email/detected/{id}/add")
    @ResponseStatus(HttpStatus.CREATED)
    public JobApplicationResponse addDetected(@PathVariable Long id,
                                              @Valid @RequestBody AddDetectedRequest req) {
        return importer.add(user.id(), id, req);
    }

    @PostMapping("/email/detected/{id}/dismiss")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void dismissDetected(@PathVariable Long id) {
        importer.dismiss(user.id(), id);
    }

    @GetMapping("/applications/{id}/replies")
    public List<EmailReplyResponse> replies(@PathVariable Long id) {
        requireOwnApplication(id);
        return replies.findByApplicationIdOrderByReceivedAtDesc(id)
                .stream().map(EmailReplyResponse::from).toList();
    }

    @PostMapping("/applications/{id}/replies/seen")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void markSeen(@PathVariable Long id) {
        requireOwnApplication(id);
        replies.markSeen(id);
    }

    private void requireOwnApplication(Long id) {
        if (!applications.existsByIdAndUserId(id, user.id())) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Application " + id + " not found");
        }
    }

    private static ResponseEntity<Void> redirect(String url) {
        return ResponseEntity.status(HttpStatus.FOUND).location(URI.create(url)).build();
    }
}
