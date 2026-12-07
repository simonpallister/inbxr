// Relative imports with explicit extensions: this module is also loaded by
// server.ts and scripts/reset.ts via Node's native TypeScript runner, which
// resolves neither the "@/..." alias nor extensionless specifiers.
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { getDb } from "./db.ts";

/**
 * Runtime configuration for inbxr.
 *
 * Precedence: database `settings` row (set via the setup wizard or admin
 * console) > environment variable (bootstrap fallback for headless installs)
 * > built-in default. After setup, the admin console is authoritative.
 *
 * A few values stay environment-only by design: PORT/HOSTNAME/SMTP_PORT bind
 * at process start, and AUTH_SECRET/ADMIN_PASSWORD are recovery mechanisms
 * that must live outside the database.
 */

export type AuthMode = "otp" | "password" | "open";
export type ReceiveMethod = "mx" | "webhook";

export const AUTH_MODES: AuthMode[] = ["otp", "password", "open"];
export const RECEIVE_METHODS: ReceiveMethod[] = ["mx", "webhook"];

export interface SmtpConfig {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  from: string;
}

export interface RuntimeConfig {
  initialized: boolean;
  mailDomain: string;
  receiveMethod: ReceiveMethod;
  authMode: AuthMode;
  otpDomain: string; // "" = no domain-wide OTP allowlist
  webhookSecret: string; // "" = webhook authentication disabled
  smtp: SmtpConfig | null; // null = not configured (dev fallback logging only)
}

/**
 * Settings are read live from the database on every access — deliberately
 * uncached so external changes (setup wizard completing, `npm run reset`
 * wiping the database, admin console edits) are visible to a running server
 * immediately. SQLite point-reads against an indexed key are microseconds.
 */
function readSetting(key: string): string | null {
  try {
    const row = getDb()
      .prepare("SELECT value FROM settings WHERE key = ?")
      .get(key) as { value: string } | undefined;
    return row?.value ?? null;
  } catch {
    return null;
  }
}

export function getSetting(key: string): string | null {
  return readSetting(key);
}

export function setSetting(key: string, value: string): void {
  getDb()
    .prepare(
      `INSERT INTO settings (key, value) VALUES (?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`
    )
    .run(key, value);
}

export function deleteSetting(key: string): void {
  getDb().prepare("DELETE FROM settings WHERE key = ?").run(key);
}

export function isInitialized(): boolean {
  if (readSetting("initialized") === "1") return true;
  // Headless/IaC escape hatch: mark initialized without the wizard.
  return process.env.INITIALIZED === "1";
}

/**
 * Database value wins; env var is the bootstrap fallback for headless
 * installs and first boot before the wizard runs.
 */
function settingOrEnv(settingKey: string, envKey: string): string {
  const dbValue = readSetting(settingKey);
  if (dbValue) return dbValue;
  return (process.env[envKey] || "").trim();
}

function parseAuthMode(raw: string): AuthMode {
  const normalized = raw.trim().toLowerCase();
  return AUTH_MODES.includes(normalized as AuthMode)
    ? (normalized as AuthMode)
    : "open";
}

function parseReceiveMethod(raw: string): ReceiveMethod {
  const normalized = raw.trim().toLowerCase();
  return RECEIVE_METHODS.includes(normalized as ReceiveMethod)
    ? (normalized as ReceiveMethod)
    : "mx";
}

export function getMailDomain(): string {
  // No default: the domain is a deliberate configuration choice (wizard
  // database row, or MAIL_DOMAIN env as a headless fallback). Empty until set.
  return settingOrEnv("mail_domain", "MAIL_DOMAIN");
}

export function getReceiveMethod(): ReceiveMethod {
  return parseReceiveMethod(settingOrEnv("receive_method", "RECEIVE_METHOD"));
}

export function getAuthMode(): AuthMode {
  if (!isInitialized()) return "open";
  return parseAuthMode(settingOrEnv("auth_mode", "AUTH_MODE") || "otp");
}

export function getOtpDomain(): string {
  return settingOrEnv("otp_domain", "AUTH_EMAIL_DOMAIN").toLowerCase();
}

export function getWebhookSecret(): string {
  return settingOrEnv("webhook_secret", "WEBHOOK_SECRET");
}

// --- Mailbox cleanup (issue: configurable trash schedule + retention) ---

export const TRASH_EMPTY_FREQS = ["hourly", "daily", "weekly", "off"] as const;
export type TrashEmptyFreq = (typeof TRASH_EMPTY_FREQS)[number];

export function getCleanupEmptyTrashFreq(): TrashEmptyFreq {
  const raw = settingOrEnv(
    "cleanup_empty_trash_freq",
    "CLEANUP_EMPTY_TRASH_FREQ"
  )
    .trim()
    .toLowerCase();
  return TRASH_EMPTY_FREQS.includes(raw as TrashEmptyFreq)
    ? (raw as TrashEmptyFreq)
    : "daily";
}

export function getCleanupRetentionDays(): number {
  const raw = settingOrEnv(
    "cleanup_retention_days",
    "CLEANUP_RETENTION_DAYS"
  ).trim();
  // 0 disables the retention window; unset or unparseable falls back to 30.
  // (Number("") is 0, so the empty string must be handled explicitly.)
  if (!raw) return 30;
  const days = Number(raw);
  return Number.isFinite(days) && days >= 0 ? Math.floor(days) : 30;
}

export function getSmtpConfig(): SmtpConfig | null {
  const host = settingOrEnv("smtp_host", "SMTP_HOST");
  if (!host) return null;

  // NOTE: SMTP_PORT is the inbound SMTP listener port (see server.ts);
  // the outbound sending port is SMTP_OUT_PORT to avoid a collision.
  const port =
    Number(settingOrEnv("smtp_out_port", "SMTP_OUT_PORT") || "587") || 587;
  const secureRaw = settingOrEnv("smtp_secure", "SMTP_SECURE").toLowerCase();
  const user = settingOrEnv("smtp_user", "SMTP_USER");
  const pass = settingOrEnv("smtp_pass", "SMTP_PASS");
  const from =
    settingOrEnv("smtp_from", "SMTP_FROM") ||
    `inbxr@${getMailDomain() || "localhost"}`;

  return {
    host,
    port,
    secure: secureRaw ? secureRaw === "true" || secureRaw === "1" : port === 465,
    user,
    pass,
    from,
  };
}

export function getRuntimeConfig(): RuntimeConfig {
  const smtp = getSmtpConfig();
  return {
    initialized: isInitialized(),
    mailDomain: getMailDomain(),
    receiveMethod: getReceiveMethod(),
    authMode: getAuthMode(),
    otpDomain: getOtpDomain(),
    webhookSecret: getWebhookSecret(),
    smtp: smtp && smtp.host ? smtp : null,
  };
}

/** Redacted view for the client (never leaks SMTP credentials or secrets). */
export interface PublicRuntimeConfig {
  initialized: boolean;
  mailDomain: string;
  receiveMethod: ReceiveMethod;
  authMode: AuthMode;
  otpDomain: string;
  smtpConfigured: boolean;
  smtpHost: string | null;
  smtpFrom: string | null;
  smtpSource: "database" | "env" | "none";
  webhookSecretConfigured: boolean;
  adminPasswordEnvConfigured: boolean;
}

export function getPublicRuntimeConfig(): PublicRuntimeConfig {
  const config = getRuntimeConfig();
  const envSmtp = Boolean((process.env.SMTP_HOST || "").trim());
  const dbSmtp = Boolean(readSetting("smtp_host"));
  return {
    initialized: config.initialized,
    mailDomain: config.mailDomain,
    receiveMethod: config.receiveMethod,
    authMode: config.authMode,
    otpDomain: config.otpDomain,
    smtpConfigured: Boolean(config.smtp),
    smtpHost: config.smtp?.host || null,
    smtpFrom: config.smtp?.from || null,
    smtpSource: config.smtp ? (dbSmtp ? "database" : "env") : "none",
    webhookSecretConfigured: Boolean(config.webhookSecret),
    adminPasswordEnvConfigured: Boolean(
      (process.env.ADMIN_PASSWORD || "").trim()
    ),
  };
}

/**
 * One-time migration for instances created before settings-driven
 * configuration existed (no `initialized` row). Legacy databases are
 * detected by peeking at the on-disk schema BEFORE getDb() auto-creates
 * missing tables: the `settings` table only exists in settings-era builds,
 * so "has mail but no settings table" reliably means a pre-wizard install.
 * Mail that merely arrived during the pre-setup window on a fresh install
 * does NOT trigger migration (otherwise a restart would lock the operator
 * out of the wizard). Fresh databases are left alone and get the wizard.
 */
export function migrateLegacyInstance(): boolean {
  const dbPath =
    process.env.DATABASE_PATH || path.join(process.cwd(), "data", "mail.db");

  // Peek at the on-disk schema before anything creates missing tables.
  let settingsTableExisted = false;
  if (fs.existsSync(dbPath)) {
    try {
      const peek = new DatabaseSync(dbPath, { readOnly: true });
      const row = peek
        .prepare(
          "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'settings'"
        )
        .get();
      settingsTableExisted = Boolean(row);
      peek.close();
    } catch {
      settingsTableExisted = false;
    }
  }

  if (readSetting("initialized") === "1") return false;

  const db = getDb();
  const count = (sql: string): number =>
    Number((db.prepare(sql).get() as { cnt: number } | undefined)?.cnt || 0);

  const hasUsers = count("SELECT COUNT(*) AS cnt FROM users") > 0;
  const hasMail =
    count("SELECT COUNT(*) AS cnt FROM emails") > 0 ||
    count("SELECT COUNT(*) AS cnt FROM mailboxes") > 0;

  // Users exist → an earlier settings-era setup completed (or partially did).
  // Otherwise only mail on a database that never had a settings table is a
  // genuine legacy install.
  const isLegacy = hasUsers || (hasMail && !settingsTableExisted);

  if (!isLegacy) return false;

  const imported: string[] = [];
  const seed = (key: string, envKey: string): void => {
    const envValue = (process.env[envKey] || "").trim();
    if (envValue) {
      setSetting(key, envValue);
      imported.push(envKey);
    }
  };

  // Domain: always persist what the instance has been using.
  setSetting("mail_domain", getMailDomain());
  seed("auth_mode", "AUTH_MODE");
  seed("otp_domain", "AUTH_EMAIL_DOMAIN");
  seed("receive_method", "RECEIVE_METHOD");
  seed("webhook_secret", "WEBHOOK_SECRET");
  seed("smtp_host", "SMTP_HOST");
  seed("smtp_out_port", "SMTP_OUT_PORT");
  seed("smtp_secure", "SMTP_SECURE");
  seed("smtp_user", "SMTP_USER");
  seed("smtp_pass", "SMTP_PASS");
  seed("smtp_from", "SMTP_FROM");

  setSetting("initialized", "1");
  console.log(
    `[Migrate] Existing inbxr database detected — imported configuration from environment (${imported.join(", ") || "defaults only"}) and marked the instance initialized. The setup wizard will not appear.`
  );
  return true;
}
