# Development Guide

## Local setup

Requires **Node.js 22.13+** (built-in `node:sqlite`, native TypeScript
execution — no `tsx`/`ts-node`).

```bash
git clone https://github.com/simonpallister/inbxr.git
cd inbxr
npm install
npm run dev
```

| URL | What |
| --- | --- |
| http://localhost:3000 | Web UI |
| `localhost:2525` | Inbound catch-all SMTP (dev port) |
| `POST http://localhost:3000/api/inbound` | Webhook ingestion |

First visit opens the setup wizard at `/setup`. In dev, when no SMTP is
configured, magic-link codes are printed to the server console and echoed
in the sign-in UI as a dev hint.

### Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Dev server — Next.js + inbound SMTP in one process |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run build` | Production Next.js build |
| `npm run start` | Production start (after build) |

### Working database

Delete `data/mail.db*` to reset everything (mail, users, settings). The
`.auth_secret` file in `data/` signs session cookies — deleting it signs
everyone out.

## Architecture

### Single process

`server.ts` boots **one Node process** that runs both:

- the **Next.js server** (app router, SSR + route handlers), and
- the **catch-all SMTP server** (`smtp-server` package).

The SMTP server does not write to the database itself. When it receives a
message it POSTs the raw RFC822 buffer to its own
`http://127.0.0.1:<port>/api/inbound` with `x-envelope-to` headers. The
route handler owns **all** SQLite writes and then emits events on an
in-process event bus (`src/lib/events.ts`), which fans out to all connected
SSE clients (`GET /api/stream`). This is why a live inbox updates without
polling, and why the process must stay single.

### Storage: SQLite via `node:sqlite`

`src/lib/db.ts` opens `DatabaseSync` once (memoized on `globalThis`) with
WAL mode. Tables:

| Table | Contents |
| --- | --- |
| `emails` | Parsed messages incl. `raw_mime`, extracted links JSON, folders/flags |
| `attachments` | BLOBs, `ON DELETE CASCADE` from emails |
| `mailboxes` | Mailbox touch/creation metadata |
| `auth_challenges` | Hashed OTP codes + magic-link tokens (TTL 10 min) |
| `users` | Accounts: email, scrypt password hash, role, OTP allowlist flag |
| `settings` | Wizard/admin-configured runtime settings (key/value) |

Schema changes are applied idempotently at startup (`CREATE TABLE IF NOT
EXISTS` + `ALTER TABLE` guarded by try/catch). **No migration framework** —
keep it that way unless the schema grows dramatically.

### Configuration resolution

`src/lib/settings.ts` resolves each value as **env var > settings table >
default**. Anything the wizard or admin console writes is a row in
`settings`; anything in the environment shadows it.

### Auth layers

| Concern | Where |
| --- | --- |
| Webmail session (90d HMAC cookie) | `src/lib/auth.ts` |
| OTP code / magic-link challenges | `src/lib/auth.ts` + `auth_challenges` |
| Password hashing (scrypt) | `src/lib/users.ts` |
| Admin session + role checks | `src/lib/auth.ts` (DB-backed re-check) |
| Outbound magic-link mail | `src/lib/mailer.ts` (nodemailer) |

Pre-setup (`open` mode) requests receive a **synthetic session** so the
whole API surface behaves identically; post-setup the synthetic path is
dead code.

### Email rendering & tracking pixels

The reading pane renders messages inside an isolated `<iframe srcDoc>`
**only when opened** (`src/components/EmailReaderPane.tsx`), so 1×1 open
pixels fire at demo time — not when a list is merely loaded. Link
extraction, UTM/ESP parameter parsing and unsubscribe protection live in
`src/lib/mail-ingest.ts` and `src/lib/link-utils.ts`.

### Vanity surfaces

Compose / Reply / Forward and the `Sent`/`Drafts` folders are intentional
no-ops — inbxr is a receive-and-inspect tool. Don't wire outbound sending
through the catch-all server.

## Conventions

- TypeScript strict; route handlers export `const dynamic = "force-dynamic"`.
- Tailwind v4 with the Google-material-ish palette (`#0b57d0` primary,
  `#1f1f1f` text, `#e1e5ea` borders, rounded-2xl cards).
- Internal session types are named `StaffSession`/staff-ish — treat them as
  "the signed-in user", not an employee concept.
- ESP references (Dotdigital `dm_i`, Klaviyo `_kx`, …) in `link-utils.ts`
  are tracking-parameter catalogs, not integrations.

## Testing a full demo loop locally

```bash
# 1. Ingest via SMTP
curl --url "smtp://localhost:2525" --mail-from x@y.com --mail-rcpt jane@inbxr.cloud \
  --upload-file test.eml

# 2. Or via webhook
curl -X POST localhost:3000/api/inbound -H 'Content-Type: application/json' \
  -d '{"to":"jane@inbxr.cloud","fromAddress":"a@b.com","fromName":"A","subject":"Hi","html":"<p>hey</p>"}'

# 3. Open http://localhost:3000/jane
```

The 9-dot menu in the UI can also seed realistic campaign mail without any
terminal.
