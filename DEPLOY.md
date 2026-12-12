# Deploying Job Tracker

This puts the whole app on one small Linux server, free of charge:

- **Oracle Cloud Always Free** virtual machine runs everything in Docker
- **DuckDNS** gives it a free name like `yourname-jobs.duckdns.org`
- **Caddy** (inside the `web` container) gets and renews the HTTPS certificate by itself
- **Google** handles sign-in, and Gmail access for users who connect it

```
browser ──https──> web (Caddy: Angular app, /api ──> backend:8080) ──> db (PostgreSQL)
                                                                       backup (daily dump)
```

Only ports 80 and 443 are open to the internet. The database and backend are reachable only
inside Docker.

Takes about an hour the first time. You need a Google account and a credit or debit card for
Oracle's identity check (Always Free resources are not charged).

## 1. Create the server (Oracle Cloud)

1. Sign up at **cloud.oracle.com** (Free Tier). Pick a home region close to your users; it
   can't be changed later.
2. **Compute → Instances → Create instance**.
   - **Image:** Canonical Ubuntu 24.04.
   - **Shape:** Ampere **VM.Standard.A1.Flex** with 2 OCPUs and 12 GB memory (Always Free
     allows up to 4 and 24 GB). If it says *out of capacity*, try another availability domain
     or try again later. The AMD *VM.Standard.E2.1.Micro* (1 GB) also works if you add swap
     (step 3).
   - **Networking:** keep the default new VCN with a public subnet and *Assign a public IPv4
     address*.
   - **SSH keys:** *Generate a key pair* and download the private key, or paste your own
     public key.
3. Note the instance's **Public IP address**.
4. Open ports 80 and 443 in Oracle's firewall: instance → subnet → **Security Lists → Default
   Security List → Add Ingress Rules**, twice:
   - Source CIDR `0.0.0.0/0`, IP protocol TCP, destination port `80`
   - Source CIDR `0.0.0.0/0`, IP protocol TCP, destination port `443`

> Oracle may reclaim Always Free instances that stay almost idle for a week. A job tracker in
> use is usually busy enough; if you're worried, upgrading the account to *Pay As You Go*
> stops reclamation, and Always Free resources stay free.

## 2. Point a name at it (DuckDNS)

1. Sign in at **duckdns.org** (with Google or GitHub).
2. Add a subdomain, e.g. `yourname-jobs`, and set its **current ip** to the server's public IP.
3. Your address is now `yourname-jobs.duckdns.org`. Check with `ping yourname-jobs.duckdns.org`.

## 3. Prepare the server

Connect (Windows PowerShell works too):

```bash
ssh -i path/to/private.key ubuntu@<public-ip>
```

Then on the server:

```bash
# Ubuntu images on Oracle block everything but SSH in iptables, on top of the Security List.
sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 80 -j ACCEPT
sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 443 -j ACCEPT
sudo netfilter-persistent save

# Docker
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker $USER
exit   # log out and back in so the docker group applies
```

Only on the 1 GB AMD machine, add swap so the build fits:

```bash
sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile
sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
```

## 4. Google sign-in and Gmail (Google Cloud Console)

Use the project and OAuth client you already have, or create new ones at
**console.cloud.google.com**.

1. **APIs & Services → Library:** make sure the **Gmail API** is enabled.
2. **Google Auth Platform → Branding** (older consoles: *OAuth consent screen*):
   - App name `Job Tracker`, your support email
   - Application home page `https://yourname-jobs.duckdns.org`
   - Privacy policy `https://yourname-jobs.duckdns.org/privacy.html`
   - Authorized domain `yourname-jobs.duckdns.org`
   - Don't upload a logo: that triggers a brand review.
3. **Clients →** your **Web application** client **→ Authorized redirect URIs**, add:
   ```
   https://yourname-jobs.duckdns.org/login/oauth2/code/google
   https://yourname-jobs.duckdns.org/api/email/oauth2callback
   ```
   Keep the `http://localhost:4200/...` ones for local development.
4. **Audience:** choose who can use it:
   - **Testing** (simplest): only the Google accounts listed under *Test users* (up to 100)
     can sign in at all. Add each person's Gmail address there.
   - **In production** (*Publish app*): anyone can sign in. Sign-in only asks for name and
     email, which needs no Google review. *Connect Gmail* asks for read-only mail access,
     which Google hasn't reviewed for this app: users see a "Google hasn't verified this
     app" screen (Advanced → Go to Job Tracker), and at most 100 people in total can
     connect Gmail.

   To lift the 100-user Gmail limit, the app would need Google's verification and a yearly
   security assessment, which is not free.
5. Copy the **Client ID** and **Client secret**; they go in `.env` next.

## 5. Start the app

On the server:

```bash
git clone https://github.com/Ainz-alt/job-tracker-app.git
cd job-tracker-app
cp .env.example .env
nano .env
```

Fill in `.env`:

| Setting | Value |
|---|---|
| `SITE_ADDRESS` | `yourname-jobs.duckdns.org` |
| `APP_BASE_URL` | `https://yourname-jobs.duckdns.org` |
| `POSTGRES_PASSWORD` | a long random string: `openssl rand -hex 24` |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | from step 4 |
| `APP_ALLOWED_EMAILS` | optional: comma-separated emails allowed in; empty means anyone Google lets through |
| `APP_TIME_ZONE` | your users' zone, e.g. `Asia/Kolkata` |

Then:

```bash
chmod 600 .env
docker compose -f docker-compose.prod.yml up -d --build
docker compose -f docker-compose.prod.yml logs -f web backend   # Ctrl+C to stop watching
```

The first build takes several minutes. Caddy logs `certificate obtained successfully` once
HTTPS is ready. Open `https://yourname-jobs.duckdns.org` and sign in.

The first account that signs in becomes the owner of any jobs that were in the database
before accounts existed. A fresh server has none.

## Day-to-day

Shorter commands: `alias dc='docker compose -f docker-compose.prod.yml'`.

**Update to the latest code**

```bash
cd job-tracker-app
git pull
docker compose -f docker-compose.prod.yml up -d --build
```

Database changes apply themselves on start. Sign-in sessions live in the backend's memory,
so everyone has to sign in again after an update (one click).

**Backups**

The `backup` container writes a compressed dump to `~/job-tracker-app/backups/` at start and
every 24 hours, and keeps 14 days. They sit on the same disk as the database, so copy them
somewhere else now and then, from your own computer:

```bash
scp -i path/to/private.key "ubuntu@<public-ip>:job-tracker-app/backups/*" ./server-backups/
```

Back up right now: `docker compose -f docker-compose.prod.yml exec backup bash /scripts/backup.sh once`

**Restore a backup** (replaces everything in the database):

```bash
gunzip -c backups/jobtracker-YYYY-MM-DD_HHMMSS.sql.gz \
  | docker compose -f docker-compose.prod.yml exec -T db psql -q -U jobtracker jobtracker
docker compose -f docker-compose.prod.yml restart backend
```

Gmail connections are stored in the `gmail_tokens` volume, not the database. If that volume
is lost, users just click *Connect Gmail* again.

**Logs**

```bash
docker compose -f docker-compose.prod.yml logs --tail 200 backend
```

## When something is wrong

| Symptom | Likely cause |
|---|---|
| Browser can't connect at all | Port 80/443 closed: check both the Security List (step 1.4) and iptables (step 3). |
| Caddy logs certificate errors | DuckDNS doesn't point at this server yet, or port 80 is closed. Let's Encrypt must reach port 80. |
| Google says `redirect_uri_mismatch` | The redirect URIs in step 4.3 don't match `APP_BASE_URL` exactly (https, no trailing slash). |
| "Access blocked … has not completed verification" | The app is in *Testing* and that account isn't a test user (step 4.4). |
| Sign-in loops back to the sign-in page | `SESSION_COOKIE_SECURE=true` while opening the site over plain http. Use the https address. |
| Login error "not on the list" | `APP_ALLOWED_EMAILS` is set and doesn't include that email. |
| Backend restarts repeatedly | `docker compose -f docker-compose.prod.yml logs backend`; usually a missing `.env` value or a wrong database password. Changing `POSTGRES_PASSWORD` after the first start does not change the database's password. |
