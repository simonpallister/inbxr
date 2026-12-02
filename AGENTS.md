# AGENTS.md

## Commands

- **Dev server (Web + SMTP)**: `npm run dev` (`node --no-warnings server.ts` — Web UI on `:3000`, SMTP catch-all on `:2525`)
- **Typecheck**: `npm run typecheck` (`tsc --noEmit`)
- **Production build**: `npm run build` (`next build`)
- **Production start**: `npm run start` (`NODE_ENV=production node --no-warnings server.ts`)

## Runtime & Architecture Constraints

- **Node >= 22.13 required**: The database layer (`src/lib/db.ts`) uses Node's built-in `node:sqlite` (`DatabaseSync`) and `server.ts` executes directly via Node 22 native TypeScript stripping (`node --no-warnings server.ts`). Do not introduce native C++ addons like `better-sqlite3` or external TypeScript runners (`tsx`), as `npm` install-scripts are blocked in this environment.
- **Single-process architecture (`server.ts`)**: Next.js and `smtp-server` run in the same Node process. When `smtp-server` receives an email (`onData`), it forwards the raw RFC822 MIME buffer via local HTTP `POST http://127.0.0.1:${port}/api/inbound` with `x-envelope-to` so the Next.js route handler owns all SQLite writes and triggers the in-process `globalThis.__mailEventBus` (`src/lib/events.ts`) for live SSE clients (`GET /api/stream`).
- **Mailparser `List-Unsubscribe` quirk**: `mailparser` normalizes `List-Unsubscribe` into a structured `parsed.headers.get("list")` object instead of keeping a flat `"list-unsubscribe"` string key. Keep the fallback logic in `src/lib/mail-ingest.ts` that reads both `parsed.headers.get("list")` and the raw MIME header.
- **Email rendering & tracking pixels**: Emails render in an isolated `<iframe srcDoc>` in `src/components/EmailReaderPane.tsx` only when selected in the reading pane so 1x1 open-tracking pixels fire on open, not on list load.
- **Vanity-only outbound UI**: Compose, Reply, Forward, and the `Sent`/`Drafts` folders are intentionally inert vanity UI for live demos—do not wire outbound SMTP sending.

## Authentication & Configuration (productised OSS)

- **Setup wizard first**: a fresh instance (no `initialized` settings row) redirects EVERY page (`/`, `/m/*`, `/admin`) to `/setup` and returns `403 { setupRequired: true }` from all APIs except the wizard's own routes, `/api/health`, `/api/settings`, `/api/auth/session` and `/api/inbound` (ingestion stays open so the wizard's go-live step can receive its test email).
- **Config precedence (inverted)**: database `settings` row (wizard/admin console) > env var (bootstrap fallback for headless installs) > default. Helper: `settingOrEnv`. The admin console is authoritative after setup.
- **Settings keys**: `initialized`, `mail_domain`, `receive_method` (mx|webhook), `webhook_secret`, `auth_mode`, `otp_domain`, `smtp_host`, `smtp_out_port`, `smtp_secure`, `smtp_user`, `smtp_pass`, `smtp_from`. Source of truth: `src/lib/settings.ts` (`getRuntimeConfig`, `getPublicRuntimeConfig` redacted view). `setSetting` keeps a cache and invalidates the domain cache.
- **`getDomain()`** lives in `src/lib/db.ts`, reads `mail_domain` (direct SQL to avoid an import cycle) with `globalThis.__inbxrDomainCache`; env `MAIL_DOMAIN` is only the fallback.
- **`SMTP_PORT` collision (important)**: `server.ts` uses `SMTP_PORT` for the *inbound* catch-all SMTP listener (prod 25 / dev 2525). The *outbound* magic-link relay port is `SMTP_OUT_PORT` (`src/lib/mailer.ts`, nodemailer). Never use `SMTP_PORT` for outbound sending.
- **Webhook secret**: settings-stored (`getWebhookSecret()`); `server.ts` attaches it to the internal SMTP→/api/inbound hop and the inbound route accepts either DB or env value, so rotation never breaks MX delivery. Admin can reveal/regenerate via `/api/admin/settings/webhook-secret`.
- **DNS checks**: `src/lib/dns-check.ts` (`node:dns`, no deps) — resolves MX, resolves MX targets, compares against `SERVER_PUBLIC_IP` env or auto-detected public IP. Endpoints: `/api/setup/dns-check` (pre-setup) and `/api/admin/settings/dns-check`. Shared UI: `src/components/DnsCheckPanel.tsx`.
- **Auth modes** (`AUTH_MODE` env fallback or `auth_mode` settings row): `otp` (magic code+link via SMTP), `password` (admin-managed users), `open` (unauthenticated, prominent warning banners — post-setup deliberate choice only).
- **Users & passwords**: `users` table (`src/lib/users.ts`) — scrypt hashes (`scrypt$salt$hash`), roles (`admin`/`user`), `otp_enabled` allowlist flag, `disabled`. Admin console (`/admin`) tabs: Overview / Mailboxes / Users / Settings. `ADMIN_PASSWORD` env remains a break-glass admin-console fallback (`verifyAdminLogin`).
- **Sessions**: HMAC-signed cookies, 90 days, secret auto-generated to `data/.auth_secret`. Post-setup `open` mode issues a synthetic session (`session.open === true`) — pages/components must treat it as "no personal identity".
- **Instance reset**: local script only — `npm run reset` (`scripts/reset.ts`, `--yes` flag, also shipped in the Docker image for `docker compose exec inbxr npm run reset`). Calls `resetInstance()` in `src/lib/reset.ts`: wipes all tables, deletes `.auth_secret` (rotating sessions; impossible when `AUTH_SECRET` env is pinned), clears settings/domain caches. No HTTP endpoint by design — host access implies authority. A running server must be restarted after reset.
- **Legacy migration**: `migrateLegacyInstance()` in settings.ts runs at boot in `server.ts` — it peeks at the on-disk schema BEFORE getDb() auto-creates tables: migration fires only for `users > 0` or (mail exists AND the file never had a `settings` table). Mail arriving during the pre-setup window on a fresh install does NOT trigger migration (a restart must not lock the operator out of the wizard).
- **Mailbox URLs live under `/m/`**: `getMailboxPath()` → `/m/{name}`, catch-all `/m/all` (`parseMailboxPath` only accepts `/m/*` paths — stray top-level paths can't create mailbox rows). Health endpoint: `GET /api/health`.

## Production Deployment (Hostinger VPS)

- **GitHub Repo**: `https://github.com/simonpallister/inbxr` (`main` branch)
- **VPS Location**: `/opt/inbxr` on host `187.127.122.191` (accessible via `ssh-vps` MCP tools)
- **Container & Ports**: `docker-compose.yml` runs container `inbxr` mapping `127.0.0.1:3010->3000` (HTTP) and `0.0.0.0:25->25` (SMTP), with SQLite persisted in `/opt/inbxr/data/mail.db`. Docker `HEALTHCHECK` hits `/api/health`.
- **Reverse Proxy**: Host-level Caddy (`/etc/caddy/Caddyfile`, admin API on `127.0.0.1:2019`) proxies `inbxr.cloud` to `localhost:3010` with `flush_interval -1` on `/api/stream*`.
- **Deploying updates**: Push a tag (`git tag vX.Y.Z && git push origin vX.Y.Z`) — GitHub Actions publishes `simonpallister/inbxr:{X.Y.Z,latest}` to Docker Hub, and Watchtower on the VPS auto-updates within 5 min. Manual: `cd /opt/inbxr && docker compose pull && docker compose up -d`. Rollback: pin a version tag in compose.
- **Docs for users live in `docs/`**: deployment.md, authentication.md, configuration.md, api.md, development.md. README is the product pitch + quick start.
