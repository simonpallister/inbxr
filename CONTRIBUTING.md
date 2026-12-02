# Contributing to inbxr

Thanks for your interest in contributing! inbxr is a self-hosted, catch-all
webmail and demo environment for email and martech professionals.

## Development setup

Requirements: **Node.js 22.13+** (the project uses Node's built-in
`node:sqlite` and native TypeScript execution — no transpiler step in dev).

```bash
git clone https://github.com/simonpallister/inbxr.git
cd inbxr
npm install
npm run dev
```

- Web UI: http://localhost:3000
- Inbound SMTP (dev): `localhost:2525`
- The first visit prompts you through the setup wizard at `/setup`.

## Useful commands

| Command             | What it does                          |
| ------------------- | ------------------------------------- |
| `npm run dev`       | Dev server (web UI + SMTP in-process) |
| `npm run typecheck` | TypeScript, no emit                   |
| `npm run build`     | Production Next.js build              |
| `npm run start`     | Production start (after build)        |

## Project structure

```
server.ts              # Single process: Next.js HTTP + inbound SMTP
src/lib/db.ts          # node:sqlite schema + query layer
src/lib/settings.ts    # Runtime config (env > database settings)
src/lib/auth.ts        # Sessions, OTP challenges, password checks
src/lib/users.ts       # User accounts + scrypt password hashing
src/lib/mailer.ts      # Outbound SMTP (magic links)
src/lib/mail-ingest.ts # MIME parsing + link/pixel extraction
src/app/api/*          # Route handlers (auth, admin, inbound, stream)
src/components/*       # React UI (inbox, login, admin, setup)
docs/                  # Deployment & configuration guides
```

## Guidelines

- **Keep the single-process architecture.** Next.js and the SMTP server share
  one Node process so inbound mail can push live updates to SSE clients.
  Don't introduce external databases, queues, or native addons — SQLite
  (`node:sqlite`) is the storage layer.
- **No new runtime dependencies without discussion.** The project is
  deliberately dependency-light.
- **Match the existing code style.** TypeScript strict mode, Next.js route
  handlers with `export const dynamic = "force-dynamic"`, Tailwind for
  styling with the in-app Google-material-ish palette.
- **Security-sensitive changes** (auth, session handling, ingestion) should
  explain their threat model in the PR description.

## Submitting changes

1. Fork and create a feature branch from `main`.
2. Run `npm run typecheck` and `npm run build` — both must pass.
3. Keep PRs focused; one feature or fix per PR.
4. Describe **what** changed and **why**; screenshots for UI changes.

## Reporting bugs & security issues

- Bugs and feature requests: open a GitHub issue.
- Security vulnerabilities: please do **not** open a public issue — see
  `SECURITY.md` for responsible disclosure.
