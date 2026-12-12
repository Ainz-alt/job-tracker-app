# Job Tracker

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
