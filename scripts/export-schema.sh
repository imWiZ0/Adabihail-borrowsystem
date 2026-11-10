#!/usr/bin/env sh
# =============================================================================
# Regenerates docs/database-schema.sql from the running database, so the file
# always matches what the migrations actually produced.
#
#   sh scripts/export-schema.sh
#
# Run from the project root with the stack running (docker compose up -d).
# =============================================================================
set -eu

OUT="docs/database-schema.sql"
mkdir -p docs

{
  cat <<'HEADER'
-- =============================================================================
-- Book Borrowing Management System — database schema (PostgreSQL)
--
-- GENERATED FILE — do not edit by hand. The source of truth is
-- backend/src/database/migrations/*.sql. Regenerate after adding a migration:
--     sh scripts/export-schema.sh
--
-- Overview
-- --------
--   admins            Administrator accounts (bcrypt password hashes)
--   admin_sessions    Login sessions; only a SHA-256 of each session token is stored
--   categories        Book categories (case-insensitive unique names)
--   books             Catalogue: title, author, publisher, year, copies,
--                     cover_key (object key in the MinIO bucket), archive flag
--   borrowers         People who borrow books, identified by normalised mobile
--   borrowings        Borrowing records: state, dates, extensions, audit columns
--   schema_migrations Applied migration files and their checksums
--
-- Relationships
-- -------------
--   categories 1──* books                 (ON DELETE SET NULL)
--   books      1──* borrowings            (ON DELETE RESTRICT — history is kept)
--   borrowers  1──* borrowings            (ON DELETE RESTRICT — history is kept)
--   admins     1──* admin_sessions        (ON DELETE CASCADE)
--   admins     1──* borrowings.approved_by / closed_by (ON DELETE SET NULL)
--
-- Displayed status (pending, active, due_soon, overdue, returned, cancelled,
-- rejected) is computed by the function borrowing_status(...) defined below.
-- =============================================================================

HEADER
  docker compose exec -T db sh -c \
    'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --schema-only --no-owner --no-privileges' |
    # Drop per-dump random tokens (\restrict lines) so the file only changes when the schema does.
    sed -e '/^\\restrict /d' -e '/^\\unrestrict /d' |
    tr -d '\r'
} > "$OUT"

echo "✓ Schema written to $OUT ($(wc -l < "$OUT") lines)"
