CREATE TABLE job_application (
    id            BIGSERIAL PRIMARY KEY,
    company       VARCHAR(150) NOT NULL,
    role          VARCHAR(150) NOT NULL,
    job_url       VARCHAR(500),
    location      VARCHAR(100),
    salary_range  VARCHAR(50),
    status        VARCHAR(30)  NOT NULL DEFAULT 'WISHLIST',
    applied_on    DATE,
    notes         TEXT,
    created_at    TIMESTAMP NOT NULL DEFAULT now(),
    updated_at    TIMESTAMP NOT NULL DEFAULT now()
);

CREATE INDEX idx_job_application_status ON job_application(status);