# Authentication & User Management

inbxr supports three sign-in modes. The mode is chosen in the first-run
setup wizard and can be changed any time in **Admin → Settings** (or forced
via the `AUTH_MODE` environment variable).

| Mode | Who can sign in | Needs SMTP? | Best for |
| --- | --- | --- | --- |
| `otp` (magic links) | A domain allowlist **and/or** users you create | Yes — to deliver the email | Teams; the recommended default |
| `password` | Users you create in the admin console | No | Air-gapped/demo networks, quick setups |
| `open` | Anyone with the URL | No | Isolated personal/throwaway environments only |

> **Before setup completes**, a fresh instance is locked: every page
> redirects to the setup wizard and APIs return `403 setupRequired`. Only
> the wizard and mail ingestion are reachable — complete setup to unlock.

---

## 1. The setup wizard (`/setup`)

On first boot (empty database), **every page redirects to the wizard** and
all APIs are locked until setup completes. It has four or five steps:

1. **Domain & mail routing** — set the mail domain; choose MX (with live
   DNS verification) or webhook delivery (with a generated ingestion
   secret).
2. **Admin account** — an email and password (min. 8 characters). This
   account is stored in the `users` table with the `admin` role and unlocks
   the admin console at `/admin`.
3. **Sign-in mode** — magic links (recommended), passwords, or open access,
   plus SMTP relay settings for magic links.
4. **Test delivery** — sends a real email through the relay (magic-link
   mode only).
5. **Go live** — send any email to `demo@<domain>` and watch it arrive.

After finishing, the wizard locks itself (`/setup` redirects home) and the
instance switches to your chosen mode. Re-running setup on an existing
install is refused — use the admin console to change settings instead.
Existing instances upgraded from older builds auto-import their previous
environment configuration and skip the wizard entirely.

## 2. Magic links (`otp` mode)

Users enter their email on the sign-in screen and receive a **6-digit code**
plus a **one-click magic link** (valid 10 minutes, single use). A verified
sign-in unlocks that browser for **90 days** (HMAC-signed cookie).

### Who is allowed to sign in?

Two independent gates, either of which grants access:

1. **Domain allowlist** — set `AUTH_EMAIL_DOMAIN=yourcompany.com` (env) or
   the equivalent field in Admin → Settings. Anyone at that domain can
   request a link.
2. **Per-user allowlist** — any user in **Admin → Users** with *magic-link
   (OTP)* enabled (admins always have it).

If neither is configured, nobody can sign in via OTP — which is the
safe-by-default posture.

### SMTP relay configuration

Magic links need an SMTP server to send through. Configure it in **Admin →
Settings → SMTP**, in the setup wizard, or via environment variables (which
always take priority):

```env
SMTP_HOST=smtp.yourprovider.com
SMTP_OUT_PORT=587          # implicit TLS (port 465) via SMTP_SECURE=true
SMTP_SECURE=false
SMTP_USER=postmaster@yourdomain.com
SMTP_PASS=...
SMTP_FROM=inbxr@yourdomain.com
```

Use **Admin → Settings → Test SMTP connection** to verify credentials before
a demo. Anything works as a relay — transactional providers (Postmark, SES,
Mailgun, Brevo), your own mail server, or a Gmail account with an app
password (`smtp.gmail.com`, port 465/587, app password as `SMTP_PASS`).

> **No SMTP configured?** In development (`NODE_ENV=development`) the code is
> printed to the server console and echoed in the UI as a dev hint. In
> production, sign-in attempts fail with a clear error instead of silently
> dropping codes.

### Abuse protection

- Codes and magic-link tokens are stored **hashed** (SHA-256), never in
  plaintext.
- Max **6 codes per email per 15 minutes**; codes expire after **10
  minutes**; max **5 verification attempts** per code.
- Magic links are single-use; verifying one invalidates any other pending
  challenge for that email.

## 3. Passwords (`password` mode)

Accounts are created only by an admin — there is no self-service signup:

1. **Admin → Users → Add User**: email, optional password (min. 8 chars),
   admin flag, magic-link permission.
2. Users sign in on the main screen with email + password.

Passwords are stored as **scrypt** hashes (`scrypt$<salt>$<hash>` with a
random 16-byte salt). Failed logins are rate-limited (20 attempts / 15 min
per instance). Users *without* a password (allowlist-only accounts) cannot
log in while `password` mode is active, but keep their allowlist entry for
when you switch modes.

## 4. Open access (`open` mode)

No authentication at all: the sign-in screen becomes a mailbox launcher and
anyone who can reach the instance can read **and delete** every mailbox.
A persistent warning banner is shown on the login screen and the mode is
flagged in the admin console. Intended for:

- local development (`npm run dev`),
- isolated demo VMs/containers on a trusted network,
- throwaway demos where the data is disposable.

If you must use it beyond localhost, restrict exposure at the network layer
(basic auth at the proxy, firewall rules, VPN).

## 5. Admin console (`/admin`)

The admin console is a separate surface from the webmail UI. Access requires
*either*:

- an **admin user session** — sign in on the main screen with an account
  that has the admin role; or
- an **admin-console login** at `/admin` itself:
  - email + password of an admin user, or
  - password-only, matched against the `ADMIN_PASSWORD` environment
    fallback.

### The `ADMIN_PASSWORD` fallback

Setting `ADMIN_PASSWORD` in the environment provides a break-glass path
into the admin console independent of the database (useful if you ever
remove your only admin user). It does **not** grant a webmail session —
mailboxes are managed through the console's mailbox inspector.

### Console capabilities

| Tab | Capabilities |
| --- | --- |
| **Overview** | Instance-wide mailbox/email stats, quick actions |
| **Mailboxes** | Search/sort every mailbox, open any inbox, delete mailboxes, empty all trash |
| **Users** | Create/remove users, set or clear passwords, toggle admin role, toggle OTP allowlist, disable/enable accounts |
| **Settings** | Switch auth mode, OTP domain allowlist, SMTP config + test send, domain & DNS check, webhook secret rotation |

Guard rails: you cannot demote or disable your own admin account, delete
your own account, or delete the last remaining admin.

## 6. Sessions

- Signed cookies (HMAC-SHA256) with a 90-day expiry; no server-side session
  store to clean up.
- The signing secret is auto-generated to `data/.auth_secret` on first boot
  (or set `AUTH_SECRET` explicitly). **Back it up with the database** —
  rotating it signs everyone out.
- Signing out clears the session cookie. Admin sessions and webmail
  sessions are separate cookies.
- Disabled/deleted users lose console access immediately (role checks hit
  the database); their webmail session cookie remains valid until expiry,
  so disable and re-issue as needed.
