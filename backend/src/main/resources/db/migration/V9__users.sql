-- Accounts: one row per Google sign-in. Every job and email suggestion belongs to one user.
CREATE TABLE app_user (
    id                    BIGSERIAL PRIMARY KEY,
    google_sub            VARCHAR(255) NOT NULL UNIQUE,
    email                 VARCHAR(320) NOT NULL,
    name                  VARCHAR(200),
    picture_url           VARCHAR(1000),
    created_at            TIMESTAMPTZ  NOT NULL DEFAULT now(),
    last_login_at         TIMESTAMPTZ,
    gmail_last_checked_at TIMESTAMPTZ,
    gmail_last_error      VARCHAR(500)
);

-- Rows from before accounts have no owner yet; the first user to sign in adopts them.
ALTER TABLE job_application ADD COLUMN user_id BIGINT REFERENCES app_user(id) ON DELETE CASCADE;
CREATE INDEX idx_job_application_user ON job_application(user_id);

ALTER TABLE detected_application ADD COLUMN user_id BIGINT REFERENCES app_user(id) ON DELETE CASCADE;
CREATE INDEX idx_detected_application_user ON detected_application(user_id);

-- Gmail message ids are per mailbox: unique per user, not across everyone.
ALTER TABLE detected_application DROP CONSTRAINT detected_application_gmail_message_id_key;
ALTER TABLE detected_application ADD CONSTRAINT uq_detected_user_message UNIQUE (user_id, gmail_message_id);
