import fs from "node:fs";
import path from "node:path";
// Relative imports with explicit extensions: this module is also loaded by
// scripts/reset.ts via Node's native TypeScript runner, which resolves
// neither the "@/..." alias nor extensionless specifiers.
import { getDb } from "./db.ts";

const CLEARED_TABLES = [
  "emails",
  "attachments",
  "mailboxes",
  "auth_challenges",
  "users",
  "settings",
];

/**
 * Wipes all instance data and returns inbxr to a fresh-install state:
 * the setup wizard appears on the next page load. The database file and
 * schema are kept — only contents are removed. Returns per-table row counts
 * (before deletion) for reporting.
 */
export function resetInstance(): Record<string, number> {
  const db = getDb();
  const counts: Record<string, number> = {};

  db.exec("BEGIN");
  try {
    for (const table of CLEARED_TABLES) {
      const row = db
        .prepare(`SELECT COUNT(*) AS cnt FROM ${table}`)
        .get() as { cnt: number };
      counts[table] = Number(row?.cnt || 0);
      db.prepare(`DELETE FROM ${table}`).run();
    }
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }

  // Rotate the session-signing secret so every existing cookie (staff and
  // admin) becomes invalid, matching a brand-new install. A running server
  // keeps the old secret in memory until restarted — the reset script warns
  // about this. (With AUTH_SECRET pinned via env, rotation is impossible by
  // design — operators managing the secret externally must rotate it.)
  globalThis.__inbxrAuthSecret = undefined;
  const dbPath =
    process.env.DATABASE_PATH || path.join(process.cwd(), "data", "mail.db");
  const secretPath = path.join(path.dirname(dbPath), ".auth_secret");
  try {
    fs.rmSync(secretPath, { force: true });
  } catch {
    // best effort — secret regenerates on next boot regardless
  }

  // Drop cached configuration so post-reset reads don't resurrect old values.
  // Settings and domain are read live from SQLite (uncached by design), so a
  // running server sees this reset immediately — no cache to clear here.
  // The signing secret above is the one state that does need a restart to
  // regenerate in-process.
  return counts;
}
