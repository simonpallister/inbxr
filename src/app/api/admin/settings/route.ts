import { NextResponse } from "next/server";
import { requireAdminAuth } from "@/lib/auth";
import {
  AUTH_MODES,
  RECEIVE_METHODS,
  TRASH_EMPTY_FREQS,
  deleteSetting,
  getCleanupEmptyTrashFreq,
  getCleanupRetentionDays,
  getPublicRuntimeConfig,
  setSetting,
  type AuthMode,
  type ReceiveMethod,
  type TrashEmptyFreq,
} from "@/lib/settings";

export const dynamic = "force-dynamic";

function normalizeDomain(raw: string): string | null {
  const clean = raw
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/^@/, "")
    .replace(/\/.*$/, "")
    .replace(/\.$/, "");
  if (!clean || !clean.includes(".")) return null;
  if (!/^[a-z0-9.-]{1,253}$/.test(clean)) return null;
  return clean;
}

export async function GET(request: Request) {
  const auth = requireAdminAuth(request);
  if (auth.errorResponse) return auth.errorResponse;

  // Environment-side configuration, for the "Runtime variables & secrets"
  // section. Secrets never leave the server: only whether they are set.
  const envSet = (key: string): boolean =>
    Boolean((process.env[key] || "").trim());
  const envVal = (key: string, fallback = ""): string =>
    (process.env[key] || "").trim() || fallback;

  const devSmtpPort = process.env.NODE_ENV === "production" ? "25" : "2525";

  return NextResponse.json({
    ...getPublicRuntimeConfig(),
    cleanup: {
      emptyTrashFreq: getCleanupEmptyTrashFreq(),
      retentionDays: getCleanupRetentionDays(),
    },
    envRuntime: {
      envOnly: [
        { key: "PORT", value: envVal("PORT", "3000"), note: "HTTP port (fixed at process start)" },
        { key: "HOSTNAME", value: envVal("HOSTNAME", "0.0.0.0"), note: "Bind address for HTTP + SMTP" },
        {
          key: "SMTP_PORT",
          value: envVal("SMTP_PORT", devSmtpPort),
          note: "Inbound catch-all SMTP listener (restart to change)",
        },
        { key: "DATABASE_PATH", value: envVal("DATABASE_PATH", "./data/mail.db"), note: "SQLite database file" },
        {
          key: "AUTH_SECRET",
          configured: envSet("AUTH_SECRET"),
          note: "Session signing key — auto-generated to data/.auth_secret when unset",
        },
        {
          key: "ADMIN_PASSWORD",
          configured: envSet("ADMIN_PASSWORD"),
          note: "Break-glass admin-console login (independent of users)",
        },
        {
          key: "INITIALIZED",
          value: envSet("INITIALIZED") ? envVal("INITIALIZED") : "not set",
          note: "Set to 1 for headless installs — skips the setup wizard",
        },
        {
          key: "SERVER_PUBLIC_IP",
          value: envSet("SERVER_PUBLIC_IP") ? envVal("SERVER_PUBLIC_IP") : "auto-detected",
          note: "Used by the DNS check when detection is unavailable",
        },
      ],
      fallbacks: [
        { key: "MAIL_DOMAIN", value: envSet("MAIL_DOMAIN") ? envVal("MAIL_DOMAIN") : null, note: "Wizard value wins once set" },
        { key: "AUTH_MODE", value: envSet("AUTH_MODE") ? envVal("AUTH_MODE") : null, note: "Wizard value wins once set" },
        { key: "AUTH_EMAIL_DOMAIN", value: envSet("AUTH_EMAIL_DOMAIN") ? envVal("AUTH_EMAIL_DOMAIN") : null, note: "Admin-console value wins once set" },
        { key: "WEBHOOK_SECRET", configured: envSet("WEBHOOK_SECRET"), note: "Admin-console value wins once set" },
        { key: "SMTP_HOST", value: envSet("SMTP_HOST") ? envVal("SMTP_HOST") : null, note: "Admin-console value wins once set" },
        { key: "SMTP_OUT_PORT", value: envSet("SMTP_OUT_PORT") ? envVal("SMTP_OUT_PORT") : null, note: "Outbound relay port (not SMTP_PORT)" },
        { key: "SMTP_USER", value: envSet("SMTP_USER") ? envVal("SMTP_USER") : null, note: "Admin-console value wins once set" },
        { key: "SMTP_PASS", configured: envSet("SMTP_PASS"), note: "Admin-console value wins once set" },
        { key: "SMTP_FROM", value: envSet("SMTP_FROM") ? envVal("SMTP_FROM") : null, note: "Admin-console value wins once set" },
      ],
    },
  });
}

export async function PUT(request: Request) {
  const auth = requireAdminAuth(request);
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const body = (await request.json()) as {
      authMode?: string;
      otpDomain?: string;
      mailDomain?: string;
      receiveMethod?: string;
      regenerateWebhookSecret?: boolean;
      webhookSecret?: string | null;
      cleanup?: {
        emptyTrashFreq?: string;
        retentionDays?: number | string | null;
      };
      smtp?: {
        host?: string | null;
        port?: number | string | null;
        secure?: boolean | null;
        user?: string | null;
        pass?: string | null;
        from?: string | null;
      };
    };

    if (body.mailDomain !== undefined) {
      const domain = normalizeDomain(body.mailDomain);
      if (!domain) {
        return NextResponse.json(
          { error: "Enter a valid domain name." },
          { status: 400 }
        );
      }
      setSetting("mail_domain", domain);
    }

    if (body.receiveMethod !== undefined) {
      if (!RECEIVE_METHODS.includes(body.receiveMethod as ReceiveMethod)) {
        return NextResponse.json(
          { error: "Invalid receive method." },
          { status: 400 }
        );
      }
      setSetting("receive_method", body.receiveMethod);
    }

    if (body.regenerateWebhookSecret) {
      setSetting("webhook_secret", crypto.randomUUID().replace(/-/g, ""));
    } else if (body.webhookSecret !== undefined) {
      setSetting("webhook_secret", body.webhookSecret?.trim() || "");
    }

    if (body.authMode !== undefined) {
      if (!AUTH_MODES.includes(body.authMode as AuthMode)) {
        return NextResponse.json(
          { error: "Invalid authentication mode." },
          { status: 400 }
        );
      }
      setSetting("auth_mode", body.authMode);
    }

    if (body.otpDomain !== undefined) {
      setSetting("otp_domain", body.otpDomain.trim().toLowerCase());
    }

    // Mailbox cleanup (issue #10). Empty value clears the DB row so the
    // env fallback / built-in default applies again.
    if (body.cleanup !== undefined) {
      const cleanup = body.cleanup;
      if (cleanup.emptyTrashFreq !== undefined) {
        const raw = cleanup.emptyTrashFreq.trim().toLowerCase();
        if (raw === "") {
          deleteSetting("cleanup_empty_trash_freq");
        } else if (TRASH_EMPTY_FREQS.includes(raw as TrashEmptyFreq)) {
          setSetting("cleanup_empty_trash_freq", raw);
        } else {
          return NextResponse.json(
            { error: "Invalid empty-trash frequency." },
            { status: 400 }
          );
        }
      }
      if (cleanup.retentionDays !== undefined) {
        if (cleanup.retentionDays === null || cleanup.retentionDays === "") {
          deleteSetting("cleanup_retention_days");
        } else {
          const days = Number(cleanup.retentionDays);
          if (!Number.isInteger(days) || days < 0) {
            return NextResponse.json(
              { error: "Retention days must be a whole number of 0 or more (0 disables)." },
              { status: 400 }
            );
          }
          setSetting("cleanup_retention_days", String(days));
        }
      }
    }

    // SMTP updates are partial: only fields explicitly provided (not null and
    // not undefined) are written. Pass `host: null` to clear the config.
    if (body.smtp !== undefined) {
      const smtp = body.smtp;
      if (smtp.host === null) {
        setSetting("smtp_host", "");
      } else if (typeof smtp.host === "string" && smtp.host.trim()) {
        setSetting("smtp_host", smtp.host.trim());
        if (smtp.port !== undefined && smtp.port !== null) {
          setSetting("smtp_out_port", String(Number(smtp.port) || 587));
        }
        if (typeof smtp.secure === "boolean") {
          setSetting("smtp_secure", smtp.secure ? "true" : "false");
        }
        if (typeof smtp.user === "string") {
          setSetting("smtp_user", smtp.user.trim());
        }
        if (typeof smtp.pass === "string" && smtp.pass) {
          setSetting("smtp_pass", smtp.pass);
        }
        if (typeof smtp.from === "string" && smtp.from.trim()) {
          setSetting("smtp_from", smtp.from.trim());
        }
      }
    }

    return NextResponse.json({ ok: true, ...getPublicRuntimeConfig() });
  } catch (err) {
    return NextResponse.json(
      { error: (err as Error).message || "Failed to update settings" },
      { status: 400 }
    );
  }
}
