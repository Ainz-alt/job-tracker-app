package com.vivek.job_tracker;

import com.google.api.client.auth.oauth2.Credential;
import com.google.api.client.auth.oauth2.StoredCredential;
import com.google.api.client.googleapis.auth.oauth2.GoogleAuthorizationCodeFlow;
import com.google.api.client.googleapis.auth.oauth2.GoogleClientSecrets;
import com.google.api.client.googleapis.auth.oauth2.GoogleTokenResponse;
import com.google.api.client.http.javanet.NetHttpTransport;
import com.google.api.client.json.gson.GsonFactory;
import com.google.api.client.util.store.DataStore;
import com.google.api.client.util.store.FileDataStoreFactory;
import com.google.api.services.gmail.Gmail;
import com.google.api.services.gmail.GmailScopes;
import java.io.IOException;
import java.nio.file.Path;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

/**
 * Per-user Gmail access (read-only). Uses the same Google OAuth client as sign-in;
 * each user's tokens are stored under their own key in the tokens directory.
 */
@Service
public class GmailAuthService {

    private static final List<String> SCOPES = List.of(GmailScopes.GMAIL_READONLY);
    private static final GsonFactory JSON = GsonFactory.getDefaultInstance();
    /** Key the single-user version stored its token under. */
    private static final String LEGACY_KEY = "me";
    private static final long STATE_TTL_SECONDS = 600;

    private final String clientId;
    private final String clientSecret;
    private final Path tokensDir;
    private final String redirectUri;
    private final NetHttpTransport transport = new NetHttpTransport();
    /** OAuth state -> who started the flow and when; checked in the callback. */
    private final Map<String, PendingState> pendingStates = new ConcurrentHashMap<>();
    private final SecureRandom random = new SecureRandom();

    private volatile GoogleAuthorizationCodeFlow flow;

    private record PendingState(Long userId, Instant created) {}

    public GmailAuthService(
            @Value("${spring.security.oauth2.client.registration.google.client-id}") String clientId,
            @Value("${spring.security.oauth2.client.registration.google.client-secret}") String clientSecret,
            @Value("${email.gmail.tokens-dir}") Path tokensDir,
            @Value("${app.base-url}") String baseUrl) {
        this.clientId = clientId;
        this.clientSecret = clientSecret;
        this.tokensDir = tokensDir;
        this.redirectUri = baseUrl + "/api/email/oauth2callback";
    }

    /** False until a real Google OAuth client id is configured. */
    public boolean isConfigured() {
        return !clientId.isBlank() && !clientId.equals(GoogleClientFileSupport.NOT_CONFIGURED);
    }

    public boolean isConnected(Long userId) {
        try {
            Credential c = credential(userId);
            return c != null && c.getRefreshToken() != null;
        } catch (IOException e) {
            return false;
        }
    }

    /** Google consent-screen URL; the state ties the callback to this user. */
    public String authorizationUrl(Long userId) throws IOException {
        Instant now = Instant.now();
        pendingStates.values().removeIf(p -> p.created().isBefore(now.minusSeconds(STATE_TTL_SECONDS)));
        byte[] bytes = new byte[16];
        random.nextBytes(bytes);
        String state = HexFormat.of().formatHex(bytes);
        pendingStates.put(state, new PendingState(userId, now));
        return flow().newAuthorizationUrl()
                .setRedirectUri(redirectUri)
                .setState(state)
                .set("prompt", "consent") // always return a refresh token
                .set("include_granted_scopes", "true")
                .build();
    }

    public void handleCallback(Long userId, String code, String state) throws IOException {
        PendingState pending = state == null ? null : pendingStates.remove(state);
        if (pending == null || !pending.userId().equals(userId)
                || pending.created().isBefore(Instant.now().minusSeconds(STATE_TTL_SECONDS))) {
            throw new IllegalStateException("Unknown or expired OAuth state");
        }
        GoogleTokenResponse token = flow().newTokenRequest(code)
                .setRedirectUri(redirectUri)
                .execute();
        flow().createAndStoreCredential(token, key(userId));
    }

    public void disconnect(Long userId) throws IOException {
        if (isConfigured()) {
            flow().getCredentialDataStore().delete(key(userId));
        }
    }

    /** Stored credential (refreshes itself and persists new tokens), or null. */
    public Credential credential(Long userId) throws IOException {
        return isConfigured() ? flow().loadCredential(key(userId)) : null;
    }

    /** Users who have connected Gmail, for the scheduled check. */
    public java.util.Set<String> connectedKeys() throws IOException {
        return isConfigured() ? flow().getCredentialDataStore().keySet() : java.util.Set.of();
    }

    static Long userIdFromKey(String key) {
        return key.startsWith("user-") ? Long.valueOf(key.substring(5)) : null;
    }

    /** Moves the single-user token to the first account. Returns true if there was one. */
    public boolean adoptLegacyToken(Long userId) {
        if (!isConfigured()) return false;
        try {
            DataStore<StoredCredential> store = flow().getCredentialDataStore();
            StoredCredential legacy = store.get(LEGACY_KEY);
            if (legacy == null) return false;
            store.set(key(userId), legacy);
            store.delete(LEGACY_KEY);
            return true;
        } catch (IOException e) {
            return false;
        }
    }

    public Gmail gmail(Credential credential) {
        return new Gmail.Builder(transport, JSON, credential)
                .setApplicationName("job-tracker")
                .build();
    }

    private static String key(Long userId) {
        return "user-" + userId;
    }

    private GoogleAuthorizationCodeFlow flow() throws IOException {
        if (flow == null) {
            synchronized (this) {
                if (flow == null) {
                    GoogleClientSecrets.Details web = new GoogleClientSecrets.Details()
                            .setClientId(clientId)
                            .setClientSecret(clientSecret);
                    GoogleClientSecrets secrets = new GoogleClientSecrets().setWeb(web);
                    flow = new GoogleAuthorizationCodeFlow.Builder(transport, JSON, secrets, SCOPES)
                            .setDataStoreFactory(new FileDataStoreFactory(tokensDir.toFile()))
                            .setAccessType("offline")
                            .build();
                }
            }
        }
        return flow;
    }
}
