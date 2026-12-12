-- Who you're talking to about a job, and which resume you sent.
ALTER TABLE job_application ADD COLUMN contact_name VARCHAR(200);
ALTER TABLE job_application ADD COLUMN contact_email VARCHAR(320);
ALTER TABLE job_application ADD COLUMN contact_phone VARCHAR(50);
ALTER TABLE job_application ADD COLUMN contact_url VARCHAR(500);
ALTER TABLE job_application ADD COLUMN resume_version VARCHAR(100);
