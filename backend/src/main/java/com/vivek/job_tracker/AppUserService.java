package com.vivek.job_tracker;

import java.time.Instant;
import java.util.Arrays;
import java.util.Set;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.oauth2.client.oidc.userinfo.OidcUserRequest;
import org.springframework.security.oauth2.client.oidc.userinfo.OidcUserService;
import org.springframework.security.oauth2.core.OAuth2AuthenticationException;
import org.springframework.security.oauth2.core.OAuth2Error;
import org.springframework.security.oauth2.core.oidc.user.OidcUser;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Google sign-in: creates or updates the account, and hands back an {@link AppOidcUser}.
 * The first account ever created adopts data saved before accounts existed.
 * Transactions are explicit (no @Transactional): this class is called on itself,
 * and the Google call in loadUser should not hold a database connection.
 */
@Service
public class AppUserService extends OidcUserService {

    private static final Logger log = LoggerFactory.getLogger(AppUserService.class);

    private final AppUserRepository users;
    private final GmailAuthService gmail;
    /** Lower-case emails allowed to sign in; empty means anyone with a Google account. */
    private final Set<String> allowedEmails;
    private final TransactionTemplate tx;

    public AppUserService(AppUserRepository users, GmailAuthService gmail, PlatformTransactionManager txManager,
                          @Value("${app.allowed-emails:}") String allowedEmails) {
        this.users = users;
        this.tx = new TransactionTemplate(txManager);
        this.gmail = gmail;
        this.allowedEmails = Arrays.stream(allowedEmails.split(","))
                .map(String::trim).map(String::toLowerCase).filter(s -> !s.isEmpty())
                .collect(Collectors.toUnmodifiableSet());
    }

    @Override
    public OidcUser loadUser(OidcUserRequest request) throws OAuth2AuthenticationException {
        OidcUser google = super.loadUser(request);
        String email = google.getEmail();
        if (email == null || !Boolean.TRUE.equals(google.getEmailVerified())) {
            throw new OAuth2AuthenticationException(new OAuth2Error("unverified_email"),
                    "Your Google account's email is not verified.");
        }
        if (!allowedEmails.isEmpty() && !allowedEmails.contains(email.toLowerCase())) {
            throw new OAuth2AuthenticationException(new OAuth2Error("not_invited"),
                    "This Job Tracker is invite-only for now.");
        }
        AppUser user = upsert(google.getSubject(), email, google.getFullName(), google.getPicture());
        return new AppOidcUser(user.getId(), google.getAuthorities(), google.getIdToken(), google.getUserInfo());
    }

    /** Also used by tests, which sign in without going through Google. */
    public AppUser upsert(String sub, String email, String name, String picture) {
        return tx.execute(status -> save(sub, email, name, picture));
    }

    private AppUser save(String sub, String email, String name, String picture) {
        AppUser user = users.findByGoogleSub(sub).orElseGet(AppUser::new);
        boolean isNew = user.getId() == null;
        user.setGoogleSub(sub);
        user.setEmail(email);
        user.setName(name);
        user.setPictureUrl(picture);
        user.setLastLoginAt(Instant.now());
        user = users.save(user);
        if (isNew && users.count() == 1) adoptLegacyData(user);
        return user;
    }

    private void adoptLegacyData(AppUser first) {
        int jobs = users.adoptOrphanApplications(first.getId());
        int detected = users.adoptOrphanDetected(first.getId());
        boolean token = gmail.adoptLegacyToken(first.getId());
        if (jobs > 0 || detected > 0 || token) {
            log.info("First account {} adopted {} jobs, {} email suggestions{}", first.getEmail(),
                    jobs, detected, token ? " and the existing Gmail connection" : "");
        }
    }
}
