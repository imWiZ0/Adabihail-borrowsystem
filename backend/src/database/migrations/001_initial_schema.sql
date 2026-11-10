-- =============================================================================
-- 001 — Initial schema for the Book Borrowing Management System
-- =============================================================================

-- Trigram indexes make "contains" searches (ILIKE '%term%') fast.
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- Keeps updated_at current on every UPDATE.
CREATE OR REPLACE FUNCTION set_updated_at() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

-- -----------------------------------------------------------------------------
-- Administrators and their sessions
-- -----------------------------------------------------------------------------
CREATE TABLE admins (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  full_name      VARCHAR(120) NOT NULL,
  email          VARCHAR(254) NOT NULL,
  password_hash  TEXT         NOT NULL,
  is_active      BOOLEAN      NOT NULL DEFAULT TRUE,
  last_login_at  TIMESTAMPTZ,
  created_at     TIMESTAMPTZ  NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX admins_email_unique ON admins (lower(email));
CREATE TRIGGER admins_set_updated_at BEFORE UPDATE ON admins
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Only a SHA-256 hash of the session token is stored; the raw token lives
-- exclusively in the admin's HTTP-only cookie.
CREATE TABLE admin_sessions (
  token_hash   CHAR(64)     PRIMARY KEY,
  admin_id     BIGINT       NOT NULL REFERENCES admins (id) ON DELETE CASCADE,
  ip_address   VARCHAR(64),
  user_agent   VARCHAR(255),
  created_at   TIMESTAMPTZ  NOT NULL DEFAULT now(),
  expires_at   TIMESTAMPTZ  NOT NULL
);
CREATE INDEX admin_sessions_admin_idx   ON admin_sessions (admin_id);
CREATE INDEX admin_sessions_expires_idx ON admin_sessions (expires_at);

-- -----------------------------------------------------------------------------
-- Catalogue
-- -----------------------------------------------------------------------------
CREATE TABLE categories (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name        VARCHAR(80)  NOT NULL,
  created_at  TIMESTAMPTZ  NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX categories_name_unique ON categories (lower(name));
CREATE TRIGGER categories_set_updated_at BEFORE UPDATE ON categories
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE books (
  id                BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  title             VARCHAR(200) NOT NULL,
  author            VARCHAR(150) NOT NULL,
  description       TEXT         NOT NULL DEFAULT '',
  category_id       BIGINT       REFERENCES categories (id) ON DELETE SET NULL,
  isbn              VARCHAR(20),
  -- Classical works can predate year 1000, so only obviously invalid years are rejected.
  publication_year  SMALLINT     CHECK (publication_year BETWEEN 1 AND 2100),
  total_copies      INTEGER      NOT NULL DEFAULT 1 CHECK (total_copies BETWEEN 1 AND 1000),
  cover_key         VARCHAR(255),
  -- Archived books are hidden from the public catalogue but keep their history.
  is_archived       BOOLEAN      NOT NULL DEFAULT FALSE,
  archived_at       TIMESTAMPTZ,
  created_at        TIMESTAMPTZ  NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE INDEX books_category_idx     ON books (category_id);
CREATE INDEX books_archived_idx     ON books (is_archived);
CREATE INDEX books_created_at_idx   ON books (created_at DESC);
CREATE INDEX books_title_trgm_idx   ON books USING gin (title gin_trgm_ops);
CREATE INDEX books_author_trgm_idx  ON books USING gin (author gin_trgm_ops);
CREATE TRIGGER books_set_updated_at BEFORE UPDATE ON books
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- -----------------------------------------------------------------------------
-- Borrowers (identified by their normalised mobile number)
-- -----------------------------------------------------------------------------
CREATE TABLE borrowers (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  full_name   VARCHAR(120) NOT NULL,
  phone       VARCHAR(20)  NOT NULL,
  email       VARCHAR(254) NOT NULL,
  notes       TEXT         NOT NULL DEFAULT '',
  created_at  TIMESTAMPTZ  NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ  NOT NULL DEFAULT now(),
  CONSTRAINT borrowers_phone_unique UNIQUE (phone)
);
CREATE INDEX borrowers_email_idx      ON borrowers (lower(email));
CREATE INDEX borrowers_name_trgm_idx  ON borrowers USING gin (full_name gin_trgm_ops);
CREATE INDEX borrowers_email_trgm_idx ON borrowers USING gin (email gin_trgm_ops);
CREATE INDEX borrowers_phone_trgm_idx ON borrowers USING gin (phone gin_trgm_ops);
CREATE TRIGGER borrowers_set_updated_at BEFORE UPDATE ON borrowers
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- -----------------------------------------------------------------------------
-- Borrowings
--   state      : the stored life-cycle state (what an admin decided)
--   status     : derived at query time from state + dates (see borrowing_status)
-- Books and borrowers use ON DELETE RESTRICT so history can never be lost.
-- -----------------------------------------------------------------------------
CREATE TABLE borrowings (
  id                   BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  reference            VARCHAR(16)  NOT NULL,
  borrower_id          BIGINT       NOT NULL REFERENCES borrowers (id) ON DELETE RESTRICT,
  book_id              BIGINT       NOT NULL REFERENCES books (id) ON DELETE RESTRICT,
  state                VARCHAR(16)  NOT NULL DEFAULT 'pending',
  source               VARCHAR(16)  NOT NULL DEFAULT 'public',
  start_date           DATE         NOT NULL,
  due_date             DATE         NOT NULL,
  original_due_date    DATE         NOT NULL,
  returned_on          DATE,
  extension_count      INTEGER      NOT NULL DEFAULT 0,
  notes                TEXT         NOT NULL DEFAULT '',
  cancellation_reason  VARCHAR(500),
  approved_at          TIMESTAMPTZ,
  approved_by          BIGINT       REFERENCES admins (id) ON DELETE SET NULL,
  closed_at            TIMESTAMPTZ,
  closed_by            BIGINT       REFERENCES admins (id) ON DELETE SET NULL,
  created_at           TIMESTAMPTZ  NOT NULL DEFAULT now(),
  updated_at           TIMESTAMPTZ  NOT NULL DEFAULT now(),

  CONSTRAINT borrowings_reference_unique UNIQUE (reference),
  CONSTRAINT borrowings_state_check
    CHECK (state IN ('pending', 'active', 'returned', 'cancelled', 'rejected')),
  CONSTRAINT borrowings_source_check CHECK (source IN ('public', 'admin')),
  CONSTRAINT borrowings_dates_check CHECK (due_date > start_date),
  CONSTRAINT borrowings_return_date_check
    CHECK (returned_on IS NULL OR returned_on >= start_date),
  CONSTRAINT borrowings_returned_state_check
    CHECK ((state = 'returned') = (returned_on IS NOT NULL)),
  CONSTRAINT borrowings_extension_count_check CHECK (extension_count >= 0)
);
CREATE INDEX borrowings_book_state_idx     ON borrowings (book_id, state);
CREATE INDEX borrowings_borrower_idx       ON borrowings (borrower_id);
CREATE INDEX borrowings_state_due_idx      ON borrowings (state, due_date);
CREATE INDEX borrowings_start_date_idx     ON borrowings (start_date);
CREATE INDEX borrowings_created_at_idx     ON borrowings (created_at DESC);
-- A borrower can hold at most one open (pending/active) record per book.
CREATE UNIQUE INDEX borrowings_one_open_per_borrower_book
  ON borrowings (borrower_id, book_id)
  WHERE state IN ('pending', 'active');
CREATE TRIGGER borrowings_set_updated_at BEFORE UPDATE ON borrowings
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- -----------------------------------------------------------------------------
-- Single source of truth for the displayed borrowing status.
-- "today" is passed in by the application (library time zone) so the result
-- never depends on the database server's clock or time-zone settings.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION borrowing_status(
  p_state          TEXT,
  p_due_date       DATE,
  p_today          DATE,
  p_due_soon_days  INTEGER
) RETURNS TEXT
LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $$
  SELECT CASE
    WHEN p_state <> 'active'                  THEN p_state
    WHEN p_due_date < p_today                 THEN 'overdue'
    WHEN p_due_date - p_today <= p_due_soon_days THEN 'due_soon'
    ELSE 'active'
  END
$$;
