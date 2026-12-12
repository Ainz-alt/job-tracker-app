-- What happens next with a job (e.g. "Technical interview"), when, and a follow-up reminder date.
ALTER TABLE job_application ADD COLUMN next_step VARCHAR(200);
ALTER TABLE job_application ADD COLUMN next_step_at TIMESTAMPTZ;
ALTER TABLE job_application ADD COLUMN follow_up_on DATE;
