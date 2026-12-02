# Security Policy

## Reporting a vulnerability

If you discover a security vulnerability in inbxr, please **do not open a
public GitHub issue**. Email the maintainer directly or use GitHub's
private vulnerability reporting (Security → Report a vulnerability) with:

- A description of the issue and its impact
- Steps to reproduce or a proof of concept
- Affected versions/commit

You can expect an initial response within a few days. Please give us a
reasonable window to fix the issue before any public disclosure.

## Scope notes

inbxr is a **self-hosted demo/mail-capture tool**. When deployed publicly it
receives arbitrary email over SMTP and HTTP. Things we consider in scope:

- Authentication/session bypass (all modes: otp, password, open)
- Admin console privilege escalation
- Inbound webhook (`/api/inbound`) authentication bypass
- Stored XSS via email HTML (rendering is iframe-sandboxed — escapes are a
  high-priority bug)
- Path traversal / SSRF in the link unroller

## Known design trade-offs

- **Open access mode** is intentionally unauthenticated and is surfaced with
  prominent warnings; it is a supported mode for isolated environments only.
- SMTP traffic is stored **unencrypted at rest** in SQLite by design (demo
  data). Do not point production mail at an inbxr instance.
- Magic links and codes are stored hashed, but the database file itself is
  the trust boundary — protect `data/` like you would any secret store.
