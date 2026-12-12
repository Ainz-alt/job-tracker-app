package com.vivek.job_tracker;

import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import java.io.IOException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

/** The signed-in account. A 401 here tells the frontend to show the sign-in page. */
@RestController
@RequestMapping("/api/me")
public class MeController {

    private static final Logger log = LoggerFactory.getLogger(MeController.class);

    public record MeResponse(Long id, String email, String name, String pictureUrl) {}

    private final CurrentUser current;
    private final AppUserRepository users;
    private final GmailAuthService gmail;

    public MeController(CurrentUser current, AppUserRepository users, GmailAuthService gmail) {
        this.current = current;
        this.users = users;
        this.gmail = gmail;
    }

    @GetMapping
    public MeResponse me() {
        AppUser u = users.findById(current.id()).orElseThrow();
        return new MeResponse(u.getId(), u.getEmail(), u.getName(), u.getPictureUrl());
    }

    /** Deletes the account and everything in it (jobs, history, emails, Gmail token), then signs out. */
    @DeleteMapping
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    public void deleteAccount(HttpServletRequest request) throws ServletException {
        Long id = current.id();
        try {
            gmail.disconnect(id);
        } catch (IOException e) {
            log.warn("Could not remove Gmail token for user {}: {}", id, e.getMessage());
        }
        users.deleteById(id); // database cascades to jobs, history, replies, suggestions
        request.logout();
    }
}
