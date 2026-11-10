#!/usr/bin/env sh
# =============================================================================
# Backs up the PostgreSQL database (custom-format dump) and the MinIO covers
# bucket into ./backups/<timestamp>/.
#
#   sh scripts/backup.sh
#
# Works with Git Bash on Windows, Linux and macOS. Run from the project root.
# =============================================================================
set -eu

STAMP=$(date +%Y%m%d-%H%M%S)
TARGET="backups/$STAMP"
mkdir -p "$TARGET"

echo "→ Dumping PostgreSQL…"
docker compose exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc -f /tmp/db.dump'
docker compose cp db:/tmp/db.dump "$TARGET/db.dump"
docker compose exec -T db rm -f /tmp/db.dump

echo "→ Copying book covers from MinIO…"
docker compose exec -T minio sh -c '
  mc alias set backup http://localhost:9000 "$MINIO_ROOT_USER" "$MINIO_ROOT_PASSWORD" >/dev/null &&
  rm -rf /tmp/covers && mc mirror --quiet backup/'"${MINIO_BUCKET:-book-covers}"' /tmp/covers'
docker compose cp minio:/tmp/covers "$TARGET/covers"
docker compose exec -T minio rm -rf /tmp/covers

echo "✓ Backup written to $TARGET"
