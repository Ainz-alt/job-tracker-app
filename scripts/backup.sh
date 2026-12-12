#!/usr/bin/env bash
# Runs inside the "backup" service (postgres image). Connection comes from
# PGHOST/PGUSER/PGPASSWORD/PGDATABASE in docker-compose.yml.
#   backup.sh        -> back up now, then once a day forever
#   backup.sh once   -> back up once and exit. Manual "backup now":
#                       docker compose exec backup bash /scripts/backup.sh once
set -euo pipefail

KEEP_DAYS="${KEEP_DAYS:-14}"
DIR=/backups

backup() {
  local file="$DIR/jobtracker-$(date +%Y-%m-%d_%H%M%S).sql.gz"
  if pg_dump --no-owner --clean --if-exists | gzip > "$file.tmp"; then
    mv "$file.tmp" "$file"
    echo "$(date -Is) backup written: $(basename "$file")"
  else
    rm -f "$file.tmp"
    echo "$(date -Is) BACKUP FAILED" >&2
    return 1
  fi
  find "$DIR" -name 'jobtracker-*.sql.gz' -mtime +"$KEEP_DAYS" -print -delete \
    | sed 's/^/removed old backup: /'
}

until pg_isready -q; do sleep 2; done

if [[ "${1:-}" == "once" ]]; then
  backup
  exit
fi

while true; do
  backup || true   # a failed night must not stop tomorrow's backup
  sleep 86400
done
