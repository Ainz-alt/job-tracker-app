-- Application-confirmation emails found in Gmail, waiting for the user to add or dismiss.
CREATE TABLE detected_application (
    id               BIGSERIAL PRIMARY KEY,
    gmail_message_id VARCHAR(64)  NOT NULL UNIQUE,
    gmail_thread_id  VARCHAR(64)  NOT NULL,
    company          VARCHAR(150),
    role             VARCHAR(150),
    site             VARCHAR(50),
    applied_on       DATE         NOT NULL,
    subject          VARCHAR(500),
    from_address     VARCHAR(320),
    state            VARCHAR(20)  NOT NULL DEFAULT 'PENDING',
    application_id   BIGINT REFERENCES job_application(id) ON DELETE SET NULL,
    created_at       TIMESTAMP    NOT NULL DEFAULT now()
);

CREATE INDEX idx_detected_application_state ON detected_application(state);
