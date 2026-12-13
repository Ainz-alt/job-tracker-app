# Job Tracker

[![CI](https://github.com/Ainz-alt/job-tracker-app/actions/workflows/ci.yml/badge.svg)](https://github.com/Ainz-alt/job-tracker-app/actions/workflows/ci.yml)

Track every job application in one place: where you applied, what happened next, who to
follow up with, and what your search looks like overall. Spring Boot + PostgreSQL backend,
Angular frontend, Sign in with Google.

## Features

- **Three views:** tabs by status, a drag-and-drop board, and a stats dashboard (funnel,
  response rate, days to first reply, applications per week, results by resume version)
- **Up next:** interviews, next steps and follow-up reminders in date order
- **Full history** of every status change, plus contact details and the resume you sent
- **Gmail (optional):** spots recruiter replies to jobs on your board, and suggests jobs from
  "thanks for applying" emails
- **Save job bookmarklet:** one click on LinkedIn, Indeed, Naukri and others fills in a new entry
- **Bulk actions:** move, star, delete or mark many jobs as ghosted at once
- **CSV import and export**, keyboard shortcuts (press `?`), dark mode
- **Accounts:** each Google account sees only its own jobs; delete your account any time
- **Daily backups** of the database, kept for 14 days

## Use it on your own PC (always on)

Needs [Docker Desktop](https://www.docker.com/products/docker-desktop/) and a Google OAuth
client (Google Cloud Console → APIs & Services → Credentials → **Web application**).

1. In the OAuth client, add these **Authorized redirect URIs**:
   - `http://localhost/login/oauth2/code/google`
   - `http://localhost/api/email/oauth2callback`
2. Create a file named `.env` in this folder (it is git-ignored):
   ```
   SITE_ADDRESS=:80
   APP_BASE_URL=http://localhost
   SESSION_COOKIE_SECURE=false
   POSTGRES_PASSWORD=any-long-random-text
   GOOGLE_CLIENT_ID=your-client-id
   GOOGLE_CLIENT_SECRET=your-client-secret
   ```
3. Start it:
   ```bash
   docker compose -f docker-compose.prod.yml up -d --build
   ```
4. Open **http://localhost** and sign in.

The containers restart by themselves, so the app is running whenever Docker Desktop is. In
Docker Desktop's **Settings → General**, tick *Start Docker Desktop when you sign in* and there
is nothing to start by hand. After pulling new code, run the command in step 3 again.

## Develop

```bash
docker compose up -d                 # PostgreSQL on port 5433 + daily backups
cd backend && ./mvnw spring-boot:run # API on http://localhost:8080
cd frontend && npx ng serve          # app on http://localhost:4200 (proxies /api to 8080)
```

Open the app on port 4200, not 8080: the dev server forwards `/api`, `/oauth2` and
`/login/oauth2` to the backend so everything shares one origin, as it does in production.
Tests: `./mvnw verify` in `backend`, `npx ng test` in `frontend`.

The backend reads the Google client from `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`, or
from the client's JSON file saved as `~/.job-tracker/credentials.json`. For development add
these redirect URIs too:

- `http://localhost:4200/login/oauth2/code/google`
- `http://localhost:4200/api/email/oauth2callback`

## Put it online

[DEPLOY.md](DEPLOY.md) hosts it for free on an Oracle Cloud Always Free server with a DuckDNS
name and automatic HTTPS. Gmail access stays limited to 100 users unless Google verifies the app.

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
every 24 hours, and deletes backups older than 14 days (`KEEP_DAYS` in the compose file).
The folder is git-ignored: it contains your data. The commands below are for the development
setup; for the always-on one add `-f docker-compose.prod.yml` after `docker compose`.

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
