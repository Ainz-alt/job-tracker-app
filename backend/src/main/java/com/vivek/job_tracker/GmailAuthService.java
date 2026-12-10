package com.vivek.job_tracker;

import com.google.api.client.auth.oauth2.Credential;
import com.google.api.client.googleapis.auth.oauth2.GoogleAuthorizationCodeFlow;
import com.google.api.client.googleapis.auth.oauth2.GoogleClientSecrets;
import com.google.api.client.googleapis.auth.oauth2.GoogleTokenResponse;
import com.google.api.client.http.javanet.NetHttpTransport;
import com.google.api.client.json.gson.GsonFactory;
import com.google.api.client.util.store.FileDataStoreFactory;
import com.google.api.services.gmail.Gmail;
import com.google.api.services.gmail.GmailScopes;
import java.io.IOException;
import java.io.Reader;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.SecureRandom;
import java.util.HexFormat;
import java.util.List;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

/**
 * Google OAuth for a single local user. The OAuth client file (downloaded from
 * Google Cloud Console) and the stored tokens both live outside the repository.
 */
@Service
public class GmailAuthService {

    private static final String USER = "me";
    private static final List<String> SCOPES = List.of(GmailScopes.GMAIL_READONLY);
    private static final GsonFactory JSON = GsonFactory.getDefaultInstance();

    private final Path credentialsFile;
    private final Path tokensDir;
    private final String redirectUri;
    private final NetHttpTransport transport;
    private final Set<String> pendingStates = ConcurrentHashMap.newKeySet();
    private final SecureRandom random = new SecureRandom();

    private volatile GoogleAuthorizationCodeFlow flow;

    public GmailAuthService(
            @Value("${email.gmail.credentials-file}") Path credentialsFile,
            @Value("${email.gmail.tokens-dir}") Path tokensDir,
            @Value("${email.gmail.redirect-uri}") String redirectUri) {
        this.credentialsFile = credentialsFile;
        this.tokensDir = tokensDir;
        this.redirectUri = redirectUri;
        this.transport = new NetHttpTransport();
    }

    public boolean isConfigured() {
        return Files.isRegularFile(credentialsFile);
    }

    public boolean isConnected() {
        try {
            Credential c = credential();
            return c != null && c.getRefreshToken() != null;
        } catch (IOException e) {
            return false;
        }
    }

    /** Google consent-screen URL; the state value is checked again in the callback. */
    public String authorizationUrl() throws IOException {
        byte[] bytes = new byte[16];
        random.nextBytes(bytes);
        String state = HexFormat.of().formatHex(bytes);
        pendingStates.add(state);
        return flow().newAuthorizationUrl()
                .setRedirectUri(redirectUri)
                .setState(state)
                .set("prompt", "consent") // always return a refresh token
                .build();
    }

    public void handleCallback(String code, String state) throws IOException {
        if (state == null || !pendingStates.remove(state)) {
            throw new IllegalStateException("Unknown OAuth state");
        }
        GoogleTokenResponse token = flow().newTokenRequest(code)
                .setRedirectUri(redirectUri)
                .execute();
        flow().createAndStoreCredential(token, USER);
    }

    public void disconnect() throws IOException {
        if (isConfigured()) {
            flow().getCredentialDataStore().delete(USER);
        }
    }

    /** Stored credential (refreshes itself and persists new tokens), or null. */
    public Credential credential() throws IOException {
        return isConfigured() ? flow().loadCredential(USER) : null;
    }

    public Gmail gmail(Credential credential) {
        return new Gmail.Builder(transport, JSON, credential)
                .setApplicationName("job-tracker")
                .build();
    }

    private GoogleAuthorizationCodeFlow flow() throws IOException {
        if (flow == null) {
            synchronized (this) {
                if (flow == null) {
                    try (Reader reader = Files.newBufferedReader(credentialsFile)) {
                        GoogleClientSecrets secrets = GoogleClientSecrets.load(JSON, reader);
                        flow = new GoogleAuthorizationCodeFlow.Builder(transport, JSON, secrets, SCOPES)
                                .setDataStoreFactory(new FileDataStoreFactory(tokensDir.toFile()))
                                .setAccessType("offline")
                                .build();
                    }
                }
            }
        }
        return flow;
    }
}
