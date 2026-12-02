# Deploying inbxr with Docker

inbxr ships as a single container: the Next.js web UI, the catch-all SMTP
server and the SQLite database all run in one Node 22 process. This guide
covers a production-style deployment on a Linux host (any VPS works).

---

## 1. Requirements

- A Linux host (Docker + Docker Compose plugin installed)
- For inbound SMTP: a domain with an **MX record** pointing at the host, and
  outbound port 25 reachable
- For the web UI: a reverse proxy with TLS (Caddy and nginx examples below)

## 2. Quick start

```bash
git clone https://github.com/simonpallister/inbxr.git
cd inbxr
cp .env.example .env    # optional — configure via editor or the setup wizard
docker compose up -d    # pulls the published image; watchtower keeps it up to date
```

The compose file:

| Port binding | Purpose |
| --- | --- |
| `127.0.0.1:3010 → 3000` | Web UI (localhost only — put your reverse proxy in front) |
| `0.0.0.0:25 → 25` | Inbound catch-all SMTP (MX traffic) |

- **Database**: persisted to `./data/mail.db` (mounted at `/data` inside the
  container).
- **Health check**: the container reports health via `GET /api/health`
  (config in `docker-compose.yml`).

### First run: the setup wizard

Open `http://<your-host>/` — a fresh instance redirects you straight into
the **setup wizard** (`/setup`) (every page does, until setup is completed;
unconfigured APIs are locked). The wizard walks through:

1. **Domain & mail routing** — set the mail domain and choose how mail
   arrives. For **MX/SMTP** delivery it shows the exact DNS records to add
   and live-checks resolution from the server itself. For **webhook**
   delivery it generates the ingestion secret and shows the endpoint URL.
   (DNS can be skipped and finished later — propagation takes time.)
2. **Admin account** — email + password; manages everything at `/admin`.
3. **Authentication mode** — magic links / passwords / open access, plus
   SMTP relay settings for magic-link delivery.
4. **Test delivery** — sends a real email through your relay.
5. **Go live** — send any email to `demo@<yourdomain>` and watch the wizard
   confirm its arrival: the only true end-to-end test of MX, firewall and
   port 25.

Until setup completes, a loud warning is printed to the container log —
complete setup promptly on internet-facing hosts (first visitor wins).

## 3. DNS & mail routing

For inbxr to receive mail as `*@yourdomain.com`:

1. **MX record**: `yourdomain.com.  MX 10 mail.yourdomain.com.`
2. **A record**: `mail.yourdomain.com → <your server IP>`
3. Open inbound TCP **25** in your firewall/security group.

> Many cloud providers block outbound port 25 by default (that affects
> *sending*, not receiving — inbxr only needs inbound 25 to accept mail).

**No MX? Use a webhook forwarder instead** — see
[api.md](api.md) for the `/api/inbound` formats that SendGrid Inbound Parse,
Mailgun Routes and Cloudflare Email Workers can POST to.

## 4. Reverse proxy (TLS + SSE)

The web UI must be proxied with TLS. **Server-Sent Events** (`/api/stream`)
need buffering disabled.

### Caddy (host-level, `/etc/caddy/Caddyfile`)

```caddyfile
yourdomain.com {
  @sse path /api/stream*
  handle @sse {
    reverse_proxy localhost:3010 {
      flush_interval -1
    }
  }
  handle {
    reverse_proxy localhost:3010
  }
}
```

### nginx

```nginx
server {
  listen 443 ssl http2;
  server_name yourdomain.com;

  location / {
    proxy_pass http://127.0.0.1:3010;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-Host $host;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
  }

  # SSE: disable buffering so live email arrival is instant
  location /api/stream {
    proxy_pass http://127.0.0.1:3010;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-Host $host;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_buffering off;
    proxy_cache off;
    proxy_read_timeout 24h;
  }
}
```

`X-Forwarded-Host` matters: magic-link emails are built from it, so include
it (Caddy does this automatically).

## 5. Environment variables

All configuration is managed in the browser (setup wizard / admin console)
and stored in the database. Environment variables in `.env` (compose loads
it automatically) act as **bootstrap fallbacks**: they pre-fill the wizard
and configure headless installs. After setup, admin-console values win.
See [configuration.md](configuration.md) for the complete reference.

Minimum for a typical deployment (or just run the wizard):

```env
MAIL_DOMAIN=yourdomain.com
AUTH_MODE=otp                      # or password
SMTP_HOST=smtp.yourprovider.com    # for magic-link delivery
SMTP_OUT_PORT=587
SMTP_USER=...
SMTP_PASS=...
SMTP_FROM=inbxr@yourdomain.com
```

> **Note:** `SMTP_PORT` (without `OUT_`) is the *inbound* SMTP listener port
> inside the container (compose sets it to 25). Never use it for your
> outbound relay port.

## 6. Operations

### Upgrades

Releases are tagged (`v1.2.3`), published to Docker Hub by GitHub Actions
(`simonpallister/inbxr:{1.2.3,latest}`), and pulled automatically by the
bundled `watchtower` service (checks every 5 minutes, recreates only
labelled containers). To update manually instead:

```bash
cd /opt/inbxr
docker compose pull
docker compose up -d
```

To roll back, pin the previous version in `docker-compose.yml`
(`image: simonpallister/inbxr:1.2.2`) and `docker compose up -d`.

SQLite migrations are applied automatically at startup (columns/tables are
added idempotently).

### Backups

The only stateful thing is the `data/` directory:

```bash
# Online-consistent backup (WAL mode is enabled)
sqlite3 data/mail.db ".backup 'backups/mail-$(date +%F).db'"
```

Or snapshot the whole `data/` directory (contains `mail.db`, WAL files and
the auto-generated `.auth_secret` used for session-cookie signing — keep it
with the database or all sessions invalidate on restore).

### Logs & diagnostics

```bash
docker logs -f inbxr
curl -s http://127.0.0.1:3010/api/health | jq
```

### Resetting the instance

To return inbxr to a brand-new install (re-run the setup wizard):

```bash
npm run reset
# review the summary, type RESET to confirm
```

Access is implied by host access — no app authentication involved. The
script deletes all mail, attachments, mailboxes, users and settings,
rotates the session secret (signing out every browser), and leaves the
setup wizard as the next page you'll see. **Restart the server afterwards**
so it picks up the fresh state.

For automation, skip the prompt with `--yes`:

```bash
npm run reset -- --yes
```

Inside the Docker deployment the script ships in the image:

```bash
docker compose exec inbxr npm run reset -- --yes
docker compose restart inbxr
```

The database file and schema are kept — only contents are removed. The
nuclear alternative (fresh database file entirely) is:

```bash
docker compose down && rm -rf data && docker compose up -d
```

> Note: if you pin `AUTH_SECRET` via environment, session cookies signed
> with it survive a reset (the secret can't be rotated by the app). Let
> inbxr manage the secret for reset semantics to hold.

### Untrusted networks checklist

- [ ] Setup wizard completed (no open-access warning on the login screen)
- [ ] `WEBHOOK_SECRET` set and configured in your webhook provider
- [ ] Web UI bound to localhost + behind a TLS reverse proxy
- [ ] Auth mode is `otp` or `password` (not `open`)
- [ ] SMTP relay credentials set (or magic-link sign-in disabled)
- [ ] `data/` directory included in backups
- [ ] Trash auto-purge understood: trashed mail older than 24 hours is
      hard-deleted (checked hourly)

## 7. Running without Docker

Works anywhere Node.js 22.13+ runs:

```bash
npm ci
npm run build
NODE_ENV=production node --no-warnings server.ts
```

`server.ts` runs directly via Node's native TypeScript support — no build
step for the server itself (the Next.js UI still needs `npm run build`).
Run it under systemd/supervisord and give it `CAP_NET_BIND_SERVICE` (or use
`setcap`) to listen on port 25 as an unprivileged user.
