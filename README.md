# Job Tracker

[![CI](https://github.com/Ainz-alt/job-tracker-app/actions/workflows/ci.yml/badge.svg)](https://github.com/Ainz-alt/job-tracker-app/actions/workflows/ci.yml)

Personal job-application tracker: Spring Boot + PostgreSQL backend, Angular frontend,
optional Gmail integration for recruiter replies and "you applied" emails.

## Run it

```bash
docker compose up -d                 # PostgreSQL + daily backups
cd backend && ./mvnw spring-boot:run # API on http://localhost:8080
cd frontend && npx ng serve          # app on http://localhost:4200
```

Gmail (optional): save the Google OAuth client file as `~/.job-tracker/credentials.json`,
restart the backend, then click **Connect Gmail** in the app.

## Save jobs from any site

Open **+ Add application** and drag the **★ Save job** button at the bottom of the form to your
bookmarks bar. On a job posting (LinkedIn, Indeed, Naukri, Greenhouse, Lever, …) click the
bookmark: the tracker opens in a new tab with a Wishlist entry filled in from the page, ready to
check and add. Text you highlight on the page goes into the notes. A job whose link is already
saved opens instead of being added twice.

## Import and export

**Export CSV** (above the job list) downloads every job as a spreadsheet file that opens in Excel or
Google Sheets. **Import CSV** reads such a file, or one from another tracker: the first row must
name at least a company and a role column (`Company`, `Position`, ...). You see a preview first:
rows without a company or role are skipped, and jobs already in the tracker are left out unless you
tick the box. Dates like `2026-12-05`, `05/12/2026` (day first) and `5 Dec 2026` are understood.

## Backups

The `backup` service writes a compressed dump to `./backups/` when it starts and then
every 24 hours, and deletes backups older than 14 days (`KEEP_DAYS` in
`docker-compose.yml`). The folder is git-ignored: it contains your data.

**Back up now**

```bash
docker compose exec backup bash /scripts/backup.sh once
```

**Restore** (stop the backend first; this replaces the current data)

```bash
docker compose run --rm --entrypoint bash backup /scripts/restore.sh jobtracker-YYYY-MM-DD_HHMMSS.sql.gz
```

Keep a copy of `./backups/` somewhere else too (cloud drive, USB) so a disk failure
doesn't take the backups with it.
