CREATE TABLE email_reply (
    id               BIGSERIAL PRIMARY KEY,
    application_id   BIGINT NOT NULL REFERENCES job_application(id) ON DELETE CASCADE,
    gmail_message_id VARCHAR(64)  NOT NULL,
    gmail_thread_id  VARCHAR(64)  NOT NULL,
    from_address     VARCHAR(320),
    subject          VARCHAR(500),
    snippet          TEXT,
    received_at      TIMESTAMP NOT NULL,
    seen             BOOLEAN   NOT NULL DEFAULT FALSE,
    created_at       TIMESTAMP NOT NULL DEFAULT now(),
    CONSTRAINT uq_email_reply_app_message UNIQUE (application_id, gmail_message_id)
);

CREATE INDEX idx_email_reply_application ON email_reply(application_id);
