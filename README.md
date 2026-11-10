# نظام استعارة الكتب - جمعية أدبي حائل — Book Borrowing Management System

An Arabic-first (RTL) library system with a **public website** where visitors browse books and request to borrow them, and an **admin dashboard** for managing books, borrowers and the full borrowing life-cycle.

| Layer          | Technology                                                                 |
| -------------- | -------------------------------------------------------------------------- |
| Frontend       | HTML5, CSS3, vanilla JavaScript (ES modules), with no frameworks or build step |
| Backend        | Node.js 24, Express 5, REST API, ES modules                               |
| Database       | PostgreSQL 17 with plain SQL, parameterised queries and SQL migrations    |
| File storage   | MinIO (S3-compatible) for every book cover                                |
| Infrastructure | Docker and Docker Compose (app, PostgreSQL, MinIO)                        |

Runtime dependencies are deliberately few: `express`, `pg`, `bcryptjs`, `multer`, `minio`, `helmet`, `express-rate-limit`.

---

## Contents

1. [Quick start](#quick-start)
2. [Features](#features)
3. [Project structure](#project-structure)
4. [Configuration](#configuration)
5. [Operations (logs, migrations, backups, MinIO)](#operations)
6. [Borrowing rules and status calculation](#borrowing-rules-and-status-calculation)
7. [Database design](#database-design)
8. [REST API](#rest-api)
9. [Security](#security)
10. [Testing](#testing)
11. [Local development without Docker](#local-development-without-docker)
12. [Production checklist](#production-checklist)

---

## Quick start

Requirements: Docker with Docker Compose v2.

```bash
cp .env.example .env        # then replace every "change-me" value
docker compose up -d
```

| URL                             | What                                                 |
| ------------------------------- | ---------------------------------------------------- |
| http://127.0.0.1:8080           | Public website                                       |
| http://127.0.0.1:8080/admin     | Admin dashboard (sign in with `ADMIN_EMAIL` / `ADMIN_PASSWORD` from `.env`) |
| http://127.0.0.1:8080/api/health | Health check (database and storage)                 |

On first start the app automatically:

1. applies the database migrations,
2. creates the first administrator from `ADMIN_EMAIL` / `ADMIN_PASSWORD`, but only if no admin exists yet,
3. loads demo books, borrowers and borrowings into an **empty** catalogue when `SEED_DEMO_DATA=true`,
4. creates the private MinIO bucket for book covers.

> The project is fully self-contained. Its Compose project is named `book-borrowing`, so its containers, volumes (`book-borrowing_postgres_data`, `book-borrowing_minio_data`) and networks never collide with other stacks on the same machine. Only the web app is published, on `127.0.0.1:8080`.

---

## Features

### Public website (`/`)

- **Home** (`/`): search, live catalogue numbers, categories and the latest books.
- **Browse** (`/books`): search by title, author or ISBN; filter by category and availability; sort; pagination. Filters are kept in the URL so links can be shared.
- **Book details** (`/book-details?id=…`): cover, description and metadata, plus live availability ("X of Y copies available", or the date it is expected back).
- **Borrow request** (`/borrow?bookId=…`): name, mobile, e-mail, book, start date and expected return date.
  - Instant validation for Saudi mobiles (05XXXXXXXX, +9665…, Arabic-Indic digits accepted), international numbers and e-mail.
  - A live check shows whether the book is free for the chosen dates.
  - On success, a confirmation with a reference number (e.g. `BR-7KQ2MX`).
  - Spam protection: a hidden honeypot field plus per-IP rate limiting.

### Admin dashboard (`/admin`)

- **Overview**: total books, available books, borrowed copies, total borrowing records, active, returned, overdue, due-soon and pending. Every card links to a filtered list. Panels list pending requests (approve or reject in one click), overdue borrowings and due-soon borrowings, with call, WhatsApp and e-mail shortcuts.
- **Borrowings**: a searchable, filterable table with borrower name, mobile, e-mail, book, start date, expected return, actual return, duration, remaining days and status.
  - Search by name, mobile (any format), e-mail, reference or book title.
  - Filter by status tab, book and date range. The date range can apply to start, due, return or request date.
  - Actions: view full details, add manually, edit dates and notes, approve, reject, mark returned, extend (+7/+14/+30 days or a chosen date), cancel, and edit borrower info.
- **Books**: add, edit, archive or restore, and delete. Upload covers (JPG/PNG/WebP, 5 MB, stored in MinIO). Manage categories. See availability and each book's borrowing history.
- **Borrowers**: contact details, borrowing counters and full borrowing history per borrower. Contact details can be edited.

---

## Project structure

```
book-borrowing-system/
├── backend/
│   ├── package.json
│   ├── src/
│   │   ├── app.js                 # Express app: API, media route, static frontends
│   │   ├── server.js              # bootstrap: migrate → first admin → seed → bucket → listen
│   │   ├── config/index.js        # validated environment configuration (single source)
│   │   ├── database/
│   │   │   ├── pool.js            # pg pool, query(), withTransaction()
│   │   │   ├── sql.js             # SqlParams: safe placeholder builder
│   │   │   ├── migrator.js        # checksum-tracked, advisory-locked SQL migrations
│   │   │   ├── cli.js             # migrate | status | seed | seed-admin
│   │   │   ├── migrations/001_initial_schema.sql
│   │   │   └── seeds/demo-data.js
│   │   ├── middleware/            # auth, security (helmet/CORS/origin), rate limits, upload, errors
│   │   ├── modules/               # one folder per feature
│   │   │   ├── auth/              #   routes → controller → service → repository
│   │   │   ├── books/
│   │   │   ├── borrowers/
│   │   │   ├── borrowings/        #   + rules, labels, presenter, occupancy SQL
│   │   │   ├── categories/
│   │   │   ├── media/             #   streams covers from private MinIO
│   │   │   └── health/
│   │   ├── services/              # storage (MinIO), clock (library "today")
│   │   └── utils/                 # validator, dates, contact normalisation, errors, logger
│   └── tests/
│       ├── unit/                  # pure logic: dates, Arabic labels, rules, validation
│       └── integration/           # end-to-end API tests against the running stack
├── frontend/
│   ├── shared/                    # design system and code used by both sites (served at /shared)
│   │   ├── css/tokens.css         #   colours, type, spacing, status colours
│   │   ├── css/base.css           #   reset, RTL typography, a11y helpers
│   │   ├── css/components.css     #   buttons, forms, badges, tables, dialogs, toasts…
│   │   └── js/core|components/    #   safe html``, API client, formatting, dialogs, pagination…
│   ├── public/                    # public website (served at /)
│   │   ├── index.html, books.html, book-details.html, borrow.html, 404.html
│   │   ├── css/  (main.css, components.css, pages/)
│   │   ├── js/   (components/, services/, pages/)
│   │   └── assets/
│   └── admin/                     # admin dashboard (served at /admin, pages guarded server-side)
│       ├── index.html, login.html, borrowings.html, books.html, borrowers.html
│       ├── css/  (admin.css, pages/)
│       └── js/   (core/, components/, services/, pages/)
├── docs/database-schema.sql            # generated schema (sh scripts/export-schema.sh)
├── docker/minio/console.override.yml   # optional: expose the MinIO console on localhost
├── docker/postgres/port.override.yml   # optional: expose PostgreSQL on localhost for desktop clients
├── scripts/backup.sh, restore.sh, export-schema.sh
├── docker-compose.yml
├── Dockerfile
├── .env.example
└── README.md
```

**Conventions**

- Each backend module follows `*.routes.js → *.controller.js → *.service.js → *.repository.js`. Routes wire middleware, controllers translate HTTP, services hold business rules and transactions, and repositories hold all SQL.
- Pure logic (date rules, Arabic labels, validation) has no I/O and is unit-tested.
- The frontend never builds HTML from raw strings. The `html` tagged template in `shared/js/core/dom.js` escapes every interpolated value.
- Pages only call `services/*`; components are reused across pages (e.g. the borrowing table and actions are shared by the dashboard, the borrowings page and both history dialogs).

---

## Configuration

All settings live in `.env` (see `.env.example` for the full list with comments).

| Variable                                    | Default            | Purpose                                                    |
| ------------------------------------------- | ------------------ | ---------------------------------------------------------- |
| `APP_PORT` / `APP_BIND_ADDRESS`             | `8080` / `127.0.0.1` | Where the web app is published on the host               |
| `APP_TIMEZONE`                              | `Asia/Riyadh`      | Defines "today" for due dates and overdue calculations     |
| `POSTGRES_DB` / `POSTGRES_USER` / `POSTGRES_PASSWORD` | —         | Database credentials (required)                            |
| `MINIO_ROOT_USER` / `MINIO_ROOT_PASSWORD`   | —                  | Object storage credentials (required, never sent to browsers) |
| `MINIO_BUCKET`                              | `book-covers`      | Private bucket for covers, created automatically           |
| `MAX_UPLOAD_MB`                             | `5`                | Cover size limit                                           |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` / `ADMIN_NAME` | —              | First admin, created only when no admin exists (password ≥ 10 chars) |
| `SESSION_TTL_HOURS`                         | `12`               | Admin session lifetime                                     |
| `COOKIE_SECURE`                             | `false`            | Set to `true` when served over HTTPS                       |
| `TRUST_PROXY`                               | `false`            | Number of reverse-proxy hops (for correct client IPs)      |
| `CORS_ORIGINS`                              | *(empty)*          | Extra allowed origins; empty means same-origin only        |
| `AUTO_MIGRATE`                              | `true`             | Apply migrations on start                                  |
| `SEED_DEMO_DATA`                            | `true` in example  | Load demo data into an empty catalogue                     |
| `DUE_SOON_DAYS`                             | `3`                | "Due soon" threshold                                       |
| `MAX_BORROW_DAYS` / `MAX_ADVANCE_DAYS`      | `30` / `60`        | Public request limits                                      |
| `RATE_LIMIT_LOGIN_MAX` / `RATE_LIMIT_BORROW_MAX` / `RATE_LIMIT_API_MAX` | `10` / `10` / `600` | Per-IP limits per 15 minutes |

---

## Operations

All commands run from the project root.

### Start, stop, status, logs

```bash
docker compose up -d                 # start (builds the app image the first time)
docker compose up -d --build         # rebuild after code changes
docker compose ps                    # status and health
docker compose logs -f app           # follow application logs (JSON lines)
docker compose logs --tail 100 db    # recent PostgreSQL logs
docker compose stop                  # stop, keeping containers
docker compose down                  # stop and remove containers (data volumes are kept)
docker compose down -v               # ⚠ also deletes the database and all covers
```

The optional Adminer viewer (`--profile tools`) is never started by a plain `docker compose up -d`.

### Migrations and seed data

Migrations run automatically on start. To run them manually:

```bash
docker compose exec app npm run db:migrate      # apply pending migrations
docker compose exec app npm run db:status       # list applied / pending migrations
docker compose exec app npm run db:seed         # demo data (only into an empty catalogue)
docker compose exec app npm run db:seed-admin   # create the first admin if none exists
```

To add a migration, create `backend/src/database/migrations/002_description.sql`. Files run in name order, each inside its own transaction, and are recorded with a checksum. Never edit a migration that has already been applied; add a new one instead.

### Viewing the database

The full schema (tables, columns, constraints, indexes, functions) is in [`docs/database-schema.sql`](docs/database-schema.sql). It is generated from the live database; regenerate it after adding a migration:

```bash
sh scripts/export-schema.sh
```

PostgreSQL is private by default. There are three ways to look inside, and all of them stay on this machine.

**1. In the browser with Adminer (no install).** Start it:

```bash
docker compose --profile tools up -d adminer
```

Then open http://127.0.0.1:8081/?pgsql=db&username=book_borrowing&db=book_borrowing. The link pre-selects PostgreSQL, the server `db`, and the user and database; enter `POSTGRES_PASSWORD` from `.env`. Stop it when done:

```bash
docker compose stop adminer
```

**2. Desktop clients (DBeaver, pgAdmin, TablePlus, DataGrip…).** Publish PostgreSQL on localhost:

```bash
docker compose -f docker-compose.yml -f docker/postgres/port.override.yml up -d db
```

Connect to host `127.0.0.1`, port `55433` (`POSTGRES_HOST_PORT`), database `POSTGRES_DB`, user `POSTGRES_USER`, password `POSTGRES_PASSWORD`. Make it private again with:

```bash
docker compose up -d db
```

**3. Command line (psql inside the container).** Opens an interactive SQL shell:

```bash
docker compose exec db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"'
```

Useful commands inside psql: `\dt` (tables), `\d books` (table structure), `SELECT title, author, publisher FROM books LIMIT 10;`, `\q` (quit).

### Backups and restore

The scripts work in Git Bash (Windows), Linux and macOS. They copy files with `docker compose cp`, so binary dumps are never corrupted by shell redirection.

```bash
sh scripts/backup.sh                           # → backups/<timestamp>/{db.dump, covers/}
sh scripts/restore.sh backups/<timestamp>      # ⚠ replaces current data (asks first)
```

The same steps by hand (database only):

```bash
docker compose exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc -f /tmp/db.dump'
docker compose cp db:/tmp/db.dump ./backups/db.dump
```

```bash
docker compose cp ./backups/db.dump db:/tmp/restore.dump
docker compose stop app
docker compose exec -T db sh -c 'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists --no-owner --single-transaction /tmp/restore.dump'
docker compose start app
```

### MinIO administration

MinIO is not published by default. To open its web console on this machine only:

```bash
docker compose -f docker-compose.yml -f docker/minio/console.override.yml up -d minio
```

Then browse to http://127.0.0.1:9101 and sign in with `MINIO_ROOT_USER` / `MINIO_ROOT_PASSWORD`. The community image brands it "SILO Console". Open **Object Browser → `book-covers` → `covers/`** to see every uploaded cover. To close it again:

```bash
docker compose up -d minio
```

Command-line access, without exposing any port:

```bash
docker compose exec minio sh -c 'mc alias set local http://localhost:9000 "$MINIO_ROOT_USER" "$MINIO_ROOT_PASSWORD" && mc ls --recursive local/book-covers'
```

> **About the MinIO image.** MinIO stopped publishing its official Docker images in late 2025, and `minio/minio` can no longer be pulled. The stack uses `pgsty/minio`, a community-maintained build of the same server that is compatible with the standard `mc` client. It is pinned to a release tag; override it with `MINIO_IMAGE` in `.env` if you use another S3-compatible image.

---

## Borrowing rules and status calculation

### Stored state vs. displayed status

Each record stores a **state** that changes only on admin actions: `pending → active → returned`, or `pending → rejected`, or `pending/active → cancelled`.

The displayed **status** is derived on every query by the SQL function `borrowing_status(state, due_date, today, due_soon_days)`. It is the single source of truth, used for listing, filtering and dashboard counts alike:

| Status     | Arabic           | When                                                   |
| ---------- | ---------------- | ------------------------------------------------------ |
| `pending`  | بانتظار الموافقة | Request awaiting approval                              |
| `active`   | نشطة             | Borrowed, return date more than `DUE_SOON_DAYS` away   |
| `due_soon` | قريبة الاستحقاق  | Borrowed, due within `DUE_SOON_DAYS` days (incl. today) |
| `overdue`  | متأخرة           | Borrowed, expected return date has passed              |
| `returned` | تم الإرجاع       | Book returned                                          |
| `cancelled`| ملغاة            | Cancelled by an admin                                  |
| `rejected` | مرفوضة           | Pending request rejected by an admin                   |

`rejected` is kept separate from `cancelled` so admins can tell declined requests from withdrawn ones.

### Date calculations

- Borrowing dates are PostgreSQL `DATE` values (no time component). The API exchanges them as `YYYY-MM-DD` strings, and the `pg` driver is configured not to convert them to JavaScript `Date` objects. This avoids off-by-one-day shifts across time zones.
- "Today" is computed by the backend in `APP_TIMEZONE` and passed into SQL. It never depends on the database server's clock zone or the visitor's browser.
- `daysRemaining = due_date − today` (whole days), and `durationDays = (returned_on or due_date) − start_date`.
- The backend words the remaining days correctly in Arabic: باقي 5 أيام · باقي يومين · باقي يوم واحد · مستحق اليوم · متأخر 3 أيام · متأخر 12 يومًا · تم الإرجاع.

### Availability and conflicts

- A pending or active record **occupies one copy** from its start date to its effective end date. For an active record that is overdue, the effective end extends to today, because the copy is still out.
- A new or changed period is accepted only if, on **every day** of that period, fewer than `total_copies` copies are occupied by other records. This check is exact even when a book has several copies.
- A borrower can have at most one open (pending or active) record per book. This is enforced in the service and by a partial unique index.
- **Race conditions**: request, approve, extend and date-edit operations run in a transaction that first locks the book row (`SELECT … FOR UPDATE`). Simultaneous requests for the last copy are serialised, and only one can succeed. This is covered by an integration test that sends 12 concurrent requests.
- Public requests must start between today and `MAX_ADVANCE_DAYS` ahead, and last at most `MAX_BORROW_DAYS`. Admins may back-date records, up to 365 days per period.
- Approving a pending request whose period has already ended is refused; edit its dates first.

### Deleting books safely

| Situation                       | Result                                                  |
| ------------------------------- | ------------------------------------------------------- |
| Book has pending/active records | Refused (409)                                           |
| Book has past records only      | **Archived**: hidden from the public catalogue, history preserved |
| Book never borrowed             | Permanently deleted, and its cover is removed from MinIO |

Borrowers and books are referenced with `ON DELETE RESTRICT`, so borrowing history can never be lost by accident.

---

## Database design

```
admins ─┬─< admin_sessions                (hashed session tokens)
        └─< borrowings.approved_by / closed_by
categories ─< books ─< borrowings >─ borrowers
```

| Table            | Notes                                                                                     |
| ---------------- | ----------------------------------------------------------------------------------------- |
| `admins`         | bcrypt password hashes, case-insensitive unique e-mail                                    |
| `admin_sessions` | SHA-256 of the session token (the raw token exists only in the HTTP-only cookie)          |
| `categories`     | case-insensitive unique name                                                              |
| `books`          | `total_copies`, `cover_key` (MinIO object key), `is_archived`; trigram indexes for search |
| `borrowers`      | unique normalised mobile (`+9665XXXXXXXX`), e-mail, notes                                 |
| `borrowings`     | `reference`, `state`, `start_date`, `due_date`, `original_due_date`, `returned_on`, `extension_count`, audit columns; CHECK constraints for dates and states |

Every table has `created_at` and `updated_at` (kept current by a trigger).

---

## REST API

Errors always look like `{ "error": { "code", "message" (Arabic), "details"?: { field: message } } }`.

**Public**

| Method | Path                                        | Description                          |
| ------ | ------------------------------------------- | ------------------------------------ |
| GET    | `/api/health`                               | Database and storage health          |
| GET    | `/api/books?search&categoryId&availability&sort&page&pageSize` | Catalogue           |
| GET    | `/api/books/options`                        | Lightweight list for pickers         |
| GET    | `/api/books/:id`                            | Book details and availability        |
| GET    | `/api/books/:id/availability?startDate&dueDate` | Is a copy free for the whole period? |
| GET    | `/api/categories`                           | Non-empty categories                 |
| GET    | `/api/borrowings/rules`                     | Library "today" and request limits   |
| POST   | `/api/borrowings`                           | Submit a borrowing request (rate-limited) |
| GET    | `/media/covers/:file`                       | Cover image streamed from MinIO      |

**Auth**: `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`.

**Admin** (session cookie required)

| Method | Path                                         | Description                       |
| ------ | -------------------------------------------- | --------------------------------- |
| GET    | `/api/admin/dashboard`                       | Statistics and overview lists     |
| GET/POST | `/api/admin/borrowings`                    | List (search, status, bookId, borrowerId, dateField, from, to, sort) / create |
| GET/PATCH | `/api/admin/borrowings/:id`               | Details / edit dates and notes    |
| POST   | `/api/admin/borrowings/:id/approve`          | Approve a pending request         |
| POST   | `/api/admin/borrowings/:id/reject`           | Reject (optional `reason`)        |
| POST   | `/api/admin/borrowings/:id/cancel`           | Cancel (optional `reason`)        |
| POST   | `/api/admin/borrowings/:id/return`           | Mark returned (optional `returnedOn`) |
| POST   | `/api/admin/borrowings/:id/extend`           | `{ dueDate }` or `{ days }`       |
| GET/POST | `/api/admin/books`                         | List / create                     |
| GET    | `/api/admin/books/options`                   | All books including archived      |
| GET/PATCH/DELETE | `/api/admin/books/:id`             | Details / update (incl. `isArchived`) / safe delete |
| POST/DELETE | `/api/admin/books/:id/cover`            | Upload (`multipart/form-data`, field `cover`) / remove cover |
| GET    | `/api/admin/books/:id/borrowings`            | Book history                      |
| GET/POST, PATCH/DELETE `/:id` | `/api/admin/categories`  | Category management               |
| GET    | `/api/admin/borrowers?search`                | Borrowers with counters           |
| GET/PATCH | `/api/admin/borrowers/:id`                | Details / edit contact info       |
| GET    | `/api/admin/borrowers/:id/borrowings`        | Borrower history                  |

---

## Security

- **Passwords**: bcrypt (12 rounds). Login timing is the same whether or not the e-mail exists, and the error message is generic.
- **Sessions**: a 256-bit random token in an `HttpOnly`, `SameSite=Strict` cookie (`Secure` when `COOKIE_SECURE=true`). Only its SHA-256 is stored. Logout and expiry invalidate the session server-side.
- **Authorisation**: every `/api/admin/*` route requires a valid session. Admin HTML pages are also guarded server-side and redirect to the login page.
- **CSRF**: SameSite=Strict cookies, plus a check that rejects state-changing requests whose `Origin` is not this site.
- **CORS**: closed by default (same origin); open it only via `CORS_ORIGINS`.
- **SQL injection**: every value is a bind parameter (`$1…`). Dynamic SQL is limited to allow-listed column and sort names.
- **XSS**: a strict Content-Security-Policy (`script-src 'self'`, no inline scripts), and auto-escaping templates in the frontend.
- **Uploads**: the declared type must be JPG/PNG/WebP, and the real type is verified from the file's magic bytes (SVG is never accepted). Size is limited, files are processed in memory, and object names are server-generated UUIDs. Covers are streamed by the backend from a private bucket, so MinIO credentials never reach the browser.
- **Rate limiting**: per IP for the API overall, login attempts and public borrowing requests.
- **Errors**: stack traces are logged server-side only; clients receive a generic Arabic message.
- **Network**: PostgreSQL and MinIO sit on an internal Docker network with no published ports and no internet access. The app is published on `127.0.0.1` only.
- **Container**: the app runs as the unprivileged `node` user, with production dependencies only.

---

## Testing

```bash
cd backend
npm install                 # once, for running tests on the host
npm test                    # unit tests: dates, Arabic labels, rules, validation (no services needed)
npm run test:integration    # end-to-end API tests against the running stack
```

The integration suite reads `ADMIN_EMAIL` / `ADMIN_PASSWORD` from the project's `.env` (override with environment variables or `BASE_URL`). It covers authentication and session invalidation, CSRF and SQL-injection resistance, MinIO upload, replace and delete, image validation and size limits, every borrowing status and Arabic label, conflict detection, the concurrency race, approve, extend, edit, return, cancel and reject, search and filters, borrower history, and safe book deletion and archiving.

> The suite sends 8 public borrowing requests per run, and the default limit is 10 per 15 minutes per IP. To run it repeatedly, start the app with a higher limit for testing:
>
> ```bash
> RATE_LIMIT_BORROW_MAX=1000 docker compose up -d app
> ```
>
> Run `docker compose up -d app` afterwards to return to `.env` values.

Test data is created with the `اختبار` label. Run `docker compose down -v && docker compose up -d` to return to a clean demo database.

---

## Local development without Docker

PostgreSQL and MinIO must be reachable, for example by running only `db` and `minio` from Compose with temporary port mappings.

```bash
cd backend
npm install
POSTGRES_HOST=localhost POSTGRES_PASSWORD=… MINIO_ENDPOINT=localhost MINIO_ACCESS_KEY=… MINIO_SECRET_KEY=… \
ADMIN_EMAIL=… ADMIN_PASSWORD=… npm run dev
```

The frontend needs no build: edit the files under `frontend/` and reload the browser. Inside Docker, rebuild with `docker compose up -d --build app`.

---

## Production checklist

- Use strong, unique values for every secret in `.env`, and keep `.env` out of version control (it is git-ignored).
- Serve behind HTTPS (a reverse proxy such as Nginx or Caddy). Set `COOKIE_SECURE=true` and `TRUST_PROXY=1`, and keep `APP_BIND_ADDRESS=127.0.0.1` so only the proxy reaches the app.
- Set `SEED_DEMO_DATA=false`.
- Schedule `scripts/backup.sh` (e.g. daily via cron) and copy `backups/` off the server.
- Optionally create a dedicated MinIO user with a bucket-scoped policy for the app instead of the root credentials.
