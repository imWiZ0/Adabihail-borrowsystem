#!/usr/bin/env sh
# =============================================================================
# Restores a backup created by scripts/backup.sh. THIS REPLACES CURRENT DATA.
#
#   sh scripts/restore.sh backups/20261110-153000
#
# Run from the project root with the stack running (docker compose up -d).
# =============================================================================
set -eu

SOURCE="${1:-}"
if [ -z "$SOURCE" ] || [ ! -f "$SOURCE/db.dump" ]; then
  echo "Usage: sh scripts/restore.sh backups/<timestamp>" >&2
  exit 1
fi

printf 'This will overwrite the current database and covers with %s. Continue? [y/N] ' "$SOURCE"
read -r answer
[ "$answer" = "y" ] || [ "$answer" = "Y" ] || { echo "Aborted."; exit 1; }

echo "→ Stopping the app…"
docker compose stop app

echo "→ Restoring PostgreSQL…"
docker compose cp "$SOURCE/db.dump" db:/tmp/restore.dump
docker compose exec -T db sh -c 'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists --no-owner --single-transaction /tmp/restore.dump'
docker compose exec -T db rm -f /tmp/restore.dump

if [ -d "$SOURCE/covers" ]; then
  echo "→ Restoring book covers to MinIO…"
  docker compose cp "$SOURCE/covers" minio:/tmp/restore-covers
  docker compose exec -T minio sh -c '
    mc alias set restore http://localhost:9000 "$MINIO_ROOT_USER" "$MINIO_ROOT_PASSWORD" >/dev/null &&
    mc mb --ignore-existing restore/'"${MINIO_BUCKET:-book-covers}"' >/dev/null &&
    mc mirror --quiet --overwrite /tmp/restore-covers restore/'"${MINIO_BUCKET:-book-covers}"' &&
    rm -rf /tmp/restore-covers'
fi

echo "→ Starting the app…"
docker compose start app
echo "✓ Restore complete"
