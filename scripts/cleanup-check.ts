/**
 * Self-check for the mailbox cleanup sweep (issue #10). Runs against a
 * throwaway SQLite database — safe to run any time:
 *   node --no-warnings scripts/cleanup-check.ts
 */
import assert from "node:assert";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

process.env.DATABASE_PATH = path.join(os.tmpdir(), `inbxr-cleanup-check-${process.pid}.db`);
process.env.INITIALIZED = "1";

const { getDb } = await import("../src/lib/db.ts");
const { setSetting, getSetting } = await import("../src/lib/settings.ts");
const { runMailCleanup } = await import("../src/lib/mail-cleanup.ts");

const daysAgo = (n: number): string =>
  new Date(Date.now() - n * 24 * 60 * 60 * 1000).toISOString();

function seed(id: string, days: number, opts?: { starred?: boolean; folder?: string }): void {
  getDb()
    .prepare(
      `INSERT INTO emails (id, mailbox, original_to, from_name, from_address,
        subject, snippet, raw_headers, extracted_links, is_starred, folder,
        received_at, trashed_at)
       VALUES (?, 'demo', 'x@y.z', 'N', 'n@y.z', ?, '', '', '', ?, ?, ?, '')`
    )
    .run(id, id, opts?.starred ? 1 : 0, opts?.folder || "inbox", daysAgo(days));
}

const count = (sql: string, ...params: Array<string | number>): number =>
  Number(
    (getDb().prepare(sql).get(...params) as { cnt: number } | undefined)?.cnt ?? 0
  );

// Defaults: retention 30, empty trash daily. Seed before any sweep so the
// first run is due (it also records the last-run stamp).
seed("old-inbox", 40);
seed("old-starred", 40, { starred: true });
seed("new-inbox", 5);
seed("in-trash", 2, { folder: "trash" });
seed("old-in-trash", 40, { folder: "trash" });

// First sweep: trash emptied unconditionally, then retention moves old inbox.
let r = runMailCleanup();
assert.equal(r.trashPurged, 2, "first sweep empties trash unconditionally");
assert.equal(
  count("SELECT COUNT(*) AS cnt FROM emails WHERE folder = 'trash'"), 1,
  "only the retention-moved row is in trash now"
);
assert.equal(r.trashed, 1, "retention moved the 40-day inbox mail");
assert.ok(getSetting("cleanup_last_trash_empty"), "last-run stamp recorded");
assert.equal(
  count("SELECT COUNT(*) AS cnt FROM emails WHERE is_starred = 1 AND folder = 'inbox'"), 1,
  "starred mail is exempt from retention"
);
assert.equal(
  count("SELECT COUNT(*) AS cnt FROM emails WHERE id = 'new-inbox'"), 1,
  "recent mail untouched"
);

// Second sweep immediately: daily freq not due -> trash keeps its row.
r = runMailCleanup();
assert.equal(r.trashPurged, 0, "daily empty not due yet");
assert.equal(
  count("SELECT COUNT(*) AS cnt FROM emails WHERE folder = 'trash'"), 1,
  "trashed retention mail survives until the next due empty"
);

// Retention disabled: 0 disables.
setSetting("cleanup_retention_days", "0");
r = runMailCleanup();
assert.equal(r.trashed, 0, "retention disabled with 0");

// Weekly freq: due stamp fresh, so no purge even after marking due.
setSetting("cleanup_empty_trash_freq", "weekly");
r = runMailCleanup();
assert.equal(r.trashPurged, 0, "weekly empty not due right after a run");

// Freq off: nothing purges even when backdated past the window.
setSetting("cleanup_empty_trash_freq", "off");
setSetting("cleanup_last_trash_empty", daysAgo(30));
r = runMailCleanup();
assert.equal(r.trashPurged, 0, "off never empties trash");

// Hourly freq: always due.
setSetting("cleanup_empty_trash_freq", "hourly");
r = runMailCleanup();
assert.equal(r.trashPurged, 1, "hourly empties trash every sweep");

// Invalid values fall back to defaults (validated parse).
setSetting("cleanup_empty_trash_freq", "bogus");
setSetting("cleanup_retention_days", "not-a-number");
const { getCleanupEmptyTrashFreq, getCleanupRetentionDays } = await import(
  "../src/lib/settings.ts"
);
assert.equal(getCleanupEmptyTrashFreq(), "daily", "bogus freq -> daily");
assert.equal(getCleanupRetentionDays(), 30, "bogus days -> 30");

fs.rmSync(process.env.DATABASE_PATH, { force: true });
console.log("cleanup-check: all assertions passed");
