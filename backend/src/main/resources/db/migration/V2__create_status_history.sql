CREATE TABLE status_history (
    id             BIGSERIAL PRIMARY KEY,
    application_id BIGINT NOT NULL REFERENCES job_application(id) ON DELETE CASCADE,
    from_status    VARCHAR(30),
    to_status      VARCHAR(30) NOT NULL,
    source         VARCHAR(20) NOT NULL DEFAULT 'MANUAL',
    changed_at     TIMESTAMP NOT NULL DEFAULT now()
);

CREATE INDEX idx_status_history_application ON status_history(application_id);

-- give existing applications a first history entry
INSERT INTO status_history (application_id, from_status, to_status, source, changed_at)
SELECT id, NULL, status, 'MANUAL', created_at FROM job_application;