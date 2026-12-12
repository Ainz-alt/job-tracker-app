package com.vivek.job_tracker;

import java.time.ZoneId;
import java.util.TimeZone;
import org.springframework.boot.EnvironmentPostProcessor;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.context.config.ConfigDataEnvironmentPostProcessor;
import org.springframework.core.Ordered;
import org.springframework.core.env.ConfigurableEnvironment;

/**
 * Sets the JVM default time zone from {@code app.time-zone} before anything
 * connects to the database, in the app and in tests alike.
 *
 * Why: Java on Windows reports India as the legacy id "Asia/Calcutta". The
 * Postgres driver sends the JVM zone to the server at connect time, and
 * PostgreSQL 16 rejects that id, so startup failed. A canonical zone avoids it.
 *
 * The zone only affects local-date logic (e.g. an email's date as "applied on").
 * Stored timestamps are TIMESTAMPTZ written in UTC, independent of this.
 */
public class TimeZoneSetup implements EnvironmentPostProcessor, Ordered {

    static final String PROPERTY = "app.time-zone";
    static final String DEFAULT_ZONE = "Asia/Kolkata";

    @Override
    public void postProcessEnvironment(ConfigurableEnvironment env, SpringApplication app) {
        String zone = env.getProperty(PROPERTY, DEFAULT_ZONE);
        TimeZone.setDefault(TimeZone.getTimeZone(ZoneId.of(zone))); // ZoneId.of fails fast on typos
    }

    @Override
    public int getOrder() {
        return ConfigDataEnvironmentPostProcessor.ORDER + 1; // after application.yml is loaded
    }
}
