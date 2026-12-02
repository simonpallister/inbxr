# Inbound API & Ingestion

inbxr accepts email through three channels — all converging on the same
parse/pixel/link pipeline and the same live-push to open browsers:

1. **Catch-all SMTP** (built into the container, port 25)
2. **HTTP webhook** (`POST /api/inbound`)
3. **Direct SMTP client** calls (e.g. `curl --url smtp://...`) against the
   same listener

---

## Webhook authentication

The ingestion secret is managed in **Admin → Domain & DNS** (stored in the
settings table; the wizard generates it for webhook deployments) with the
`WEBHOOK_SECRET` env var as a bootstrap fallback. When a secret is
configured from either source, requests must present it as the
`x-webhook-secret` header or the `secret` query parameter — otherwise
`401 Unauthorized`.

```bash
curl -X POST "https://yourdomain.com/api/inbound" \
  -H "x-webhook-secret: $WEBHOOK_SECRET" \
  ...
```

The internal SMTP → webhook hop automatically attaches the stored secret, so
rotating it in the admin console never breaks MX delivery.

## Provider guides

Any service that can POST the raw message works. Two common ones:

### Cloudflare Email Routing + Email Workers (suggested)

Cloudflare accepts mail for your domain (it adds its own
`route*.mx.cloudflare.net` MX records automatically) and a Worker POSTs it
to inbxr. No inbound port 25, no DNS records of yours to manage.

1. **Enable Email Routing** — Cloudflare dashboard → your zone →
   *Email → Email Routing*: first **add a destination address** (any
   mailbox you control) and click the verification link Cloudflare sends —
   Email Routing won't activate until a destination is verified. Then
   **enable Email Routing**. The MX records (`route*.mx.cloudflare.net`)
   are added for you.
2. **Create the Worker** — *Workers & Pages → Create application →
   Worker → Start with Hello World!* (name it `inbxr-ingest`, then
   *Deploy*). Open the deployed worker → *Edit code*, replace the default
   code with this handler, and *Deploy* again:

   ```js
   export default {
     async email(message, env, ctx) {
       await fetch("https://your-inbxr-host/api/inbound", {
         method: "POST",
         headers: {
           "content-type": "message/rfc822",
           "x-webhook-secret": env.INBXR_WEBHOOK_SECRET,
         },
         body: message.raw, // raw RFC822 stream
       });
     },
   };
   ```

3. **Add the secret** — Worker *Settings → Variables*:
   `INBXR_WEBHOOK_SECRET` = the instance's webhook secret (Admin →
   Domain & DNS). Keeping it in a variable (not the code) lets you rotate
   it without redeploying.
4. **Route catch-all to the Worker** — *Email Routing → Routing rules →
   Catch-all → Send to a Worker* → `inbxr-ingest` → enable.
5. **Test** — email `demo@yourdomain.com` from any mailbox; it should
   appear in inbxr's catch-all (`/m/all`) within seconds.

Notes: `message.raw` is the complete original MIME message, so
attachments, headers and open-pixels survive intact. Plus-tag addressing
(`name+tag@`) works because the full `To:` is preserved. Email Routing is
free on Cloudflare plans but requires the zone's DNS to be hosted on
Cloudflare.

### SendGrid Inbound Parse

*Settings → Inbound Parse → Add host & URL*: hostname `mx.yourdomain.com`
(or your domain), URL `https://your-inbxr-host/api/inbound`, and check
*POST the raw, full MIME message*. Point an MX record at
`mx.sendgrid.net`. SendGrid posts multipart form data with the message in
the `email` field — inbxr's multipart branch reads it directly.

## `POST /api/inbound`

One endpoint, three payload styles (detected by `Content-Type`):

### 1. JSON (custom webhooks, Cloudflare Email Workers, Postmark)

```bash
curl -X POST http://localhost:3000/api/inbound \
  -H "Content-Type: application/json" \
  -d '{
    "to": "jane.smith123+vip@inbxr.cloud",
    "fromName": "AETHER Studio",
    "fromAddress": "concierge@aetherstudio.com",
    "replyTo": "concierge@aetherstudio.com",
    "subject": "Your Private Autumn Preview",
    "listUnsubscribe": "https://aetherstudio.com/unsub",
    "headers": { "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
    "html": "<h2>Hi Jane,</h2><p>Your private preview is live.</p>",
    "text": "Hi Jane, your private preview is live."
  }'
```

| Field | Required | Notes |
| --- | --- | --- |
| `to` | ✔ (falls back to `demo`) | Recipient. Plus-tags (`name+tag@`) route into `name`'s inbox with a badge. |
| `fromAddress` / `from` | ✔ | Email address; `"Name <addr>"` strings are parsed. |
| `fromName` | ✖ | Display name; parsed from `from` when omitted. |
| `subject` | ✖ | Defaults to `(no subject)`. |
| `html` / `text` | ✖ | Bodies. Hidden preheader text is extracted for list previews. |
| `listUnsubscribe` | ✖ | Shown as a Gmail-style Unsubscribe link; used to protect bulk link-unrolling. |
| `headers` | ✖ | Extra headers to store/inspect (`List-Unsubscribe-Post`, `Feedback-ID`, …). |
| `replyTo`, `receivedAt`, `isRead`, `isStarred` | ✖ | |
| `rawMime` / `raw` + `recipients`/`to` | — | Alternative: send a complete RFC822 string and it's parsed like real mail. |

### 2. Raw MIME

Send a complete RFC822 message with `Content-Type: message/rfc822` (also
accepts `text/plain` / `application/octet-stream`). The envelope recipient
comes from the `x-envelope-to` header when present, otherwise from the MIME
`To:` header.

```bash
curl -X POST http://localhost:3000/api/inbound \
  -H "Content-Type: message/rfc822" \
  -H "x-envelope-to: jane.smith123@inbxr.cloud" \
  --data-binary @message.eml
```

### 3. Multipart form-data (SendGrid Inbound Parse / Mailgun)

Posts the whole MIME message in the `email` (SendGrid) or `body-mime`
(Mailgun) field; `to`/`recipient`, `from`, `subject`, `html`, `text` fields
are honored when the provider posts structured fields instead.

```
POST /api/inbound
Content-Type: multipart/form-data
  email=@message.eml
```

**Response** (all variants):

```json
{ "ok": true, "delivered": 1, "emails": [{ "id": "...", "mailbox": "jane.smith123", "...": "..." }] }
```

## SMTP ingestion

The built-in SMTP server accepts mail for **any** address at any domain
(catch-all, `authOptional`). Dev runs on `2525`, production on `25`:

```bash
curl --url "smtp://localhost:2525" \
  --mail-from "campaigns@martech.io" \
  --mail-rcpt "jane.smith123+smtp@inbxr.cloud" \
  --upload-file - << 'EOF'
From: "Martech Cloud" <campaigns@martech.io>
To: jane.smith123+smtp@inbxr.cloud
Subject: Direct SMTP Delivery Test
List-Unsubscribe: <https://martech.io/unsub>
Content-Type: text/html; charset="UTF-8"

<html><body>
<div style="display:none">Delivered over SMTP!&zwnj;&nbsp;</div>
<h2>Hello from SMTP</h2>
<p>This message was ingested directly via the built-in catch-all SMTP server.</p>
</body></html>
EOF
```

Max message size: 25 MB. Multiple `RCPT TO`s are accepted; each recipient
gets its own copy/routing.

## Other endpoints

| Endpoint | Auth | Description |
| --- | --- | --- |
| `GET /api/health` | none | Container health: `{ status, database, initialized, authMode, smtpConfigured }` (`503` when the DB is unreachable). |
| `GET /api/settings` | none | Public basics: `{ domain, smtpPort }`. |
| `GET /api/auth/session` | none | Current session state: `{ authenticated, email, open, authMode, initialized, domain }`. |
| `GET /api/stream` | session | Server-Sent Events: live email arrivals and mailbox updates. |
| `GET /api/mailboxes` | session | Mailbox list with live unread/total counts. |

There is intentionally **no HTTP reset endpoint** — wiping an instance is a
host-level operation: run `npm run reset` on the machine (or
`docker compose exec inbxr npm run reset`). See
[deployment.md](deployment.md#resetting-the-instance).
| `GET /api/setup` | pre-setup | Wizard bootstrap state (domain prefill, receive method). |
| `POST /api/setup` | pre-setup only | Completes first-run setup (see below). |
| `GET /api/setup/dns-check?domain=&ip=` | pre-setup | Live MX/A verification for the wizard. |
| `GET /api/setup/inbound-status?since=N` | pre-setup | Total email count — powers the wizard's go-live arrival check without exposing mailbox data. |
| `POST /api/setup/test-smtp {to}` | pre-setup | Sends a real test email through the configured relay. |

> **Pre-setup lock:** until the wizard completes, every other endpoint
> (mailboxes, emails, stream, admin) returns
> `403 { error, setupRequired: true }`. Mail ingestion (`/api/inbound`) and
> the wizard's own routes stay reachable so the go-live step can receive its
> test email.

### `POST /api/setup`

Available **only while the instance is uninitialized**; refused afterwards.

```json
{
  "adminEmail": "admin@yourcompany.com",
  "adminPassword": "at-least-8-chars",
  "authMode": "otp",
  "mailDomain": "yourdomain.com",
  "receiveMethod": "mx",
  "webhookSecret": "generated-hex (webhook mode)",
  "otpDomain": "yourcompany.com",
  "smtp": { "host": "smtp.example.com", "port": 587, "secure": false, "user": "...", "pass": "...", "from": "inbxr@yourdomain.com" }
}
```

For infrastructure-as-code installs: bring the container up with
`INITIALIZED=1` — the wizard never appears and env fallbacks apply — then
manage users/settings through the admin API (`/api/admin/*`).
