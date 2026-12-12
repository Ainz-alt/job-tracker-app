#!/usr/bin/env bash
# Restore a backup into the database. Stop the backend first.
#   docker compose run --rm --entrypoint bash backup /scripts/restore.sh jobtracker-2026-12-12_101500.sql.gz
set -euo pipefail

name="${1:?usage: restore.sh <backup file name in ./backups>}"
file="/backups/$(basename "$name")"
[[ -f "$file" ]] || { echo "No such backup: $file" >&2; ls /backups >&2; exit 1; }

until pg_isready -q; do sleep 2; done
echo "Restoring $(basename "$file") into $PGDATABASE ..."
gunzip -c "$file" | psql --quiet --set ON_ERROR_STOP=1 > /dev/null
echo "Done."
