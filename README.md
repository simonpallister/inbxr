# inbxr

**Self-hosted catch-all webmail for live email & martech demos.**

Point a domain (or a webhook forwarder) at inbxr, type any persona username — `jane.smith123`, `alex.vip`, anything — and showcase a modern, Gmail-style inbox where campaign emails arrive **instantly**. No mailbox setup, no seed scripts, no staged screenshots.

[![CI](https://github.com/simonpallister/inbxr/actions/workflows/ci.yml/badge.svg)](https://github.com/simonpallister/inbxr/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
![Node](https://img.shields.io/badge/node-22.13%2B-green)

> **Who is this for?** Email marketers, martech consultants, ESP teams and solution engineers who need a *believable* inbox on stage: triggered campaigns, transactional journeys, dynamic content, ESP link tracking — without waiting on a real mailbox or exposing a real one.

<!-- TODO: add a screenshot here: ![inbxr demo](docs/images/screenshot-inbox.png) -->

---

## Why inbxr

Real inboxes are slow, cluttered and risky to demo from. Staging screenshots go stale the moment a stakeholder says *"can you show that again, live?"*. inbxr gives you a throwaway, pixel-accurate inbox that is *live* every single time:

- **Zero mailbox provisioning** — the catch-all SMTP server accepts mail for *any* address at your domain. `jane.smith123`, `lisa.vip`, `qawithaverylongname` — just type it and the inbox exists (mailboxes live under `/m/`: `inbxr.cloud/m/jane.smith123`, catch-all at `/m/all`).
- **Real-time arrival** — messages stream into the open inbox over Server-Sent Events with a live toast. No refresh, no "did it land yet?".
- **Tracking pixels fire *when you open the email*** — messages render in an isolated iframe only when selected in the reading pane, so 1×1 open beacons fire at demo-time, not list-load time.
- **Plausible by construction** — hidden preheaders extracted for the list preview, `List-Unsubscribe` headers become a Gmail-style unsubscribe link, `+tag` sub-addressing routes into the base inbox with a badge while preserving the original `To:` header.

### Built for martech storytelling

- **Side-by-side persona Compare Mode** — open any two emails (even across different personas) in a full-width split view with synchronized scrolling, plus subject/preheader/body diff badges. Perfect for dynamic-content variants (`jane+gold` vs `alex+prospect`).
- **Link unroller & redirect audit** — `Show original → Links & UTMs` follows opaque ESP click-wrappers through up to 8 redirect hops and reports the final landing page, status codes and latency.
- **ESP-aware parameter extraction** — surfaces `utm_*` plus Klaviyo (`_kx`), Mailchimp (`mc_cid`/`mc_eid`), HubSpot (`_hsenc`), Salesforce (`sfmc_id`), Marketo (`mkt_tok`), Dotdigital (`dm_i`/`dm_t`) and ad-click IDs (`gclid`, `fbclid`, `msclkid`).
- **Unsubscribe-safe bulk unrolling** — five detection signals (header URLs, path patterns, anchor/aria text, sentence context, mid-redirect `Location` guards) stop the audit from clicking unsubscribe links on stage.
- **Disguised presenter tools** — a quiet 9-dot menu lets you fire a test campaign, seed realistic background mail, reset the mailbox, or copy a ready-to-run webhook `curl` — without breaking the demo illusion.
- **Martech Inspector** — audit tracking pixels, MIME headers, raw HTML and plain-text fallbacks; toggle Desktop (`100%`) and Mobile (`375px`) viewports.

### Operations without a platform team

- **One container, one file** — Next.js web UI, catch-all SMTP server and SQLite all live in a single Node process. No Redis, no Postgres, no sidecars.
- **Three authentication modes** — magic links delivered by *your own SMTP*, admin-managed email+password accounts, or open access for isolated environments. Configured in a 60-second setup wizard on first run.
- **Admin console** — audit every mailbox, manage users, switch auth modes, test SMTP, empty trash, from `/admin`.
- **Ingest from anywhere** — MX delivery over SMTP *or* webhook ingestion (JSON, SendGrid/Mailgun multipart, raw RFC822) with an optional shared secret.

---

## Quick start (Docker)

```bash
git clone https://github.com/simonpallister/inbxr.git
cd inbxr
docker compose up -d --build
```

- Web UI: `http://localhost:3010` — a fresh install redirects straight into
  the **setup wizard**: set your domain (with live DNS verification for MX,
  or a webhook secret for forwarders), create the admin account, pick a
  sign-in mode, and test delivery end-to-end.
- Inbound SMTP listens on port **25** (MX traffic) and the webhook endpoint is `POST /api/inbound`.

Then send it something:

```bash
curl -X POST http://localhost:3010/api/inbound \
  -H "Content-Type: application/json" \
  -d '{
    "to": "jane.smith123+vip@inbxr.cloud",
    "fromName": "AETHER Studio",
    "fromAddress": "concierge@aetherstudio.com",
    "subject": "Your Private Autumn Preview",
    "listUnsubscribe": "https://aetherstudio.com/unsub",
    "html": "<div style=\"display:none\">Unlocked: 20% off for Gold Members.&zwnj;&nbsp;</div><h2>Hi Jane,</h2><p>Your private preview is live.</p><a href=\"https://aetherstudio.com/shop?utm_source=demo&utm_medium=email&utm_campaign=autumn_vip\">Explore the Edit</a>"
  }'
```

For real MX delivery, reverse-proxy your domain to the web port and point the domain's MX record at the host running inbxr. Full guides:

| Guide | Contents |
| --- | --- |
| **[Deployment](docs/deployment.md)** | Docker, reverse proxies (Caddy/nginx), DNS/MX, webhook forwarders, backups, production checklist |
| **[Authentication](docs/authentication.md)** | Setup wizard, magic links over SMTP, user management, admin bootstrap & recovery |
| **[Configuration](docs/configuration.md)** | Every environment variable, settings precedence, database settings |
| **[API](docs/api.md)** | Inbound webhook formats, SMTP ingestion, health checks |
| **[Development](docs/development.md)** | Local dev, architecture deep-dive |

---

## How it works

```
 ESP / Mail Server ──SMTP:25──▶ ┌─────────────────────────────┐
                                │  inbxr (single container)   │
 SendGrid/Mailgun/   ──HTTP───▶ │  Next.js UI  ·  SMTP server │──▶ SQLite (/data/mail.db)
 Cloudflare webhook             │  SSE hub    ·  Ingestion    │
                                └─────────────────────────────┘
 Browser ◀── live updates (SSE) + split-pane webmail UI
```

One Node process runs the Next.js server *and* an SMTP server (`smtp-server`). Inbound mail — whether from MX delivery or an HTTP webhook — is parsed (`mailparser`), its links and pixels are extracted, and the stored message is pushed to any connected browser over `/api/stream`. The SQLite database is the only stateful thing; mount it and you can lift-and-shift the container.

## Roadmap

- Deliverability scorecard: HTML byte size vs Gmail's 102 KB clipping threshold, RFC 8058 one-click unsubscribe validation, DKIM `d=` / `Feedback-ID` parsing
- Dark mode & "images blocked" preview toggles
- Pre-send QA & accessibility checklist (alt text, broken links, truncation lengths)
- Direct email permalinks (`?msg=<id>`) and `.eml` export

See the [full backlog](https://github.com/simonpallister/inbxr/issues) or open an issue with your idea — contributions welcome (see [CONTRIBUTING.md](CONTRIBUTING.md)).

## License

[MIT](LICENSE)
