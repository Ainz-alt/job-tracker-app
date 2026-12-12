package com.vivek.job_tracker;

import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.HashMap;
import java.util.Map;
import org.springframework.boot.EnvironmentPostProcessor;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.context.config.ConfigDataEnvironmentPostProcessor;
import org.springframework.core.Ordered;
import org.springframework.core.env.ConfigurableEnvironment;
import org.springframework.core.env.MapPropertySource;

/**
 * Local development convenience: when GOOGLE_CLIENT_ID is not set, read the client id
 * and secret from the OAuth client JSON downloaded from Google Cloud Console
 * (email.gmail.credentials-file). Without either, a placeholder lets the app start
 * with sign-in and Gmail switched off.
 */
public class GoogleClientFileSupport implements EnvironmentPostProcessor, Ordered {

    static final String NOT_CONFIGURED = "not-configured";
    private static final String ID = "spring.security.oauth2.client.registration.google.client-id";
    private static final String SECRET = "spring.security.oauth2.client.registration.google.client-secret";

    @Override
    public void postProcessEnvironment(ConfigurableEnvironment env, SpringApplication app) {
        String id = env.getProperty("GOOGLE_CLIENT_ID", "");
        if (!id.isBlank()) return; // application.yml maps the env vars

        Map<String, Object> props = new HashMap<>();
        props.put(ID, NOT_CONFIGURED);
        props.put(SECRET, NOT_CONFIGURED);
        String file = env.getProperty("email.gmail.credentials-file", "");
        if (!file.isBlank() && Files.isRegularFile(Path.of(file))) {
            try {
                JsonObject root = JsonParser.parseString(Files.readString(Path.of(file))).getAsJsonObject();
                JsonObject client = root.has("web") ? root.getAsJsonObject("web") : root.getAsJsonObject("installed");
                props.put(ID, client.get("client_id").getAsString());
                props.put(SECRET, client.get("client_secret").getAsString());
            } catch (IOException | RuntimeException e) {
                // leave the placeholder: the app starts, sign-in reports it isn't set up
            }
        }
        env.getPropertySources().addFirst(new MapPropertySource("googleClientFile", props));
    }

    @Override
    public int getOrder() {
        return ConfigDataEnvironmentPostProcessor.ORDER + 2; // after application.yml
    }
}
