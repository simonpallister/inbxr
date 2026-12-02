/**
 * Resets a local inbxr instance back to a fresh install: wipes all mail,
 * mailboxes, users and settings, rotates the session secret, and returns the
 * instance to the setup wizard.
 *
 * Access is implied by host access — no app authentication involved.
 *
 * Usage:
 *   npm run reset          # prompts for confirmation
 *   npm run reset -- --yes # skip confirmation (for scripts/CI)
 *   docker compose exec inbxr npm run reset   # inside the container
 */
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline/promises";
import { resetInstance } from "../src/lib/reset.ts";

const dbPath =
  process.env.DATABASE_PATH || path.join(process.cwd(), "data", "mail.db");

if (!fs.existsSync(dbPath)) {
  console.log(`No database found at ${dbPath} — nothing to reset.`);
  process.exit(0);
}

if (!process.argv.includes("--yes")) {
  console.warn(
    "\nThis deletes ALL mail, attachments, mailboxes, users and settings,\n" +
      "rotates the session secret (signing out every browser), and returns\n" +
      "inbxr to the setup wizard. This cannot be undone.\n"
  );
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  const answer = await rl.question('Type "RESET" to confirm (anything else aborts): ');
  rl.close();
  if (answer.trim() !== "RESET") {
    console.log("Aborted — nothing was changed.");
    process.exit(0);
  }
}

const counts = resetInstance();

const summary = Object.entries(counts)
  .filter(([, count]) => count > 0)
  .map(([table, count]) => `${table}: ${count}`)
  .join(", ");

console.log(
  summary
    ? `\nReset complete — deleted rows (${summary}).`
    : "\nReset complete — database was already empty."
);
console.log("Session secret rotated (all signed-in browsers are signed out).");
console.log(
  "\nIf the server is running, restart it so it picks up the fresh state:\n" +
    "  npm run dev                      (local)\n" +
    "  docker compose restart inbxr     (Docker)\n\n" +
    "Then open the app — you will land on the setup wizard."
);
