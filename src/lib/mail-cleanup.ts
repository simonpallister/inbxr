// Relative imports with explicit extensions: this module is also loaded by
// server.ts via Node's native TypeScript runner, which resolves neither the
// "@/..." alias nor extensionless specifiers.
import { emptyTrashEmails, trashStaleEmails } from "./db.ts";
import {
  getCleanupEmptyTrashFreq,
  getCleanupRetentionDays,
  getSetting,
  setSetting,
} from "./settings.ts";

/**
 * Shared mailbox cleanup sweep (issue #10), run by the hourly background
 * tick in server.ts and opportunistically on GET /api/emails.
 *
 * Rule 1 — empty Trash on the configured schedule (hourly/daily/weekly/off).
 * Runs unconditionally over everything in Trash: starred mail gets no
 * protection there. The last run is tracked in the settings table so the
 * hourly tick only fires the purge when the frequency is due.
 *
 * Rule 2 — retention window: move non-starred mail older than N days
 * (received_at) to Trash, exactly like a manual delete. Runs on every
 * sweep; the query is an indexed range scan on received_at. Rule 1 runs
 * first so freshly-trashed retention mail survives until the next due run.
 */

const LAST_TRASH_EMPTY_KEY = "cleanup_last_trash_empty";

const FREQ_MIN_HOURS: Record<string, number> = {
  hourly: 0,
  daily: 24,
  weekly: 24 * 7,
};

export interface CleanupResult {
  trashPurged: number; // permanently deleted by rule 1
  trashed: number; // moved to Trash by rule 2
}

export function runMailCleanup(): CleanupResult {
  const result: CleanupResult = { trashPurged: 0, trashed: 0 };

  const freq = getCleanupEmptyTrashFreq();
  const minHours = FREQ_MIN_HOURS[freq];
  if (minHours !== undefined) {
    const last = getSetting(LAST_TRASH_EMPTY_KEY);
    const lastMs = last ? Date.parse(last) : NaN;
    const due =
      !last || Number.isNaN(lastMs) || Date.now() - lastMs >= minHours * 3600_000;
    if (due) {
      result.trashPurged = emptyTrashEmails();
      setSetting(LAST_TRASH_EMPTY_KEY, new Date().toISOString());
    }
  }

  result.trashed = trashStaleEmails(getCleanupRetentionDays());

  return result;
}
