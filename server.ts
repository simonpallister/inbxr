import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { parse } from "node:url";
import next from "next";
import { SMTPServer } from "smtp-server";
import { runMailCleanup } from "./src/lib/mail-cleanup.ts";
import {
  getWebhookSecret,
  isInitialized,
  migrateLegacyInstance,
} from "./src/lib/settings.ts";

// Pre-load .env with Node's native parser (or literal line parser) so '$' in passwords isn't stripped by @next/env dotenv-expand
const localEnvPath = path.join(process.cwd(), ".env");
if (fs.existsSync(localEnvPath)) {
  const rawEnv = fs.readFileSync(localEnvPath, "utf8");
  for (const line of rawEnv.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIndex = trimmed.indexOf("=");
    if (eqIndex <= 0) continue;
    const key = trimmed.slice(0, eqIndex).trim();
    let val = trimmed.slice(eqIndex + 1).trim();
    if (
      (val.startsWith("'") && val.endsWith("'")) ||
      (val.startsWith('"') && val.endsWith('"'))
    ) {
      val = val.slice(1, -1);
    }
    if (process.env[key] === undefined) {
      process.env[key] = val;
    }
  }
}

const dev = process.env.NODE_ENV !== "production";
const hostname = process.env.HOSTNAME || "0.0.0.0";
const port = Number(process.env.PORT || 3000);
const configuredSmtpPort = Number(
  process.env.SMTP_PORT || (dev ? 2525 : 25)
);

const app = next({ dev, hostname, port });
const handle = app.getRequestHandler();

async function bootstrap() {
  // Import legacy env-based configuration into the settings table before
  // anything reads it (existing installs skip the setup wizard).
  migrateLegacyInstance();

  if (!isInitialized()) {
    console.warn(
      `\n*********************************************************\n` +
        `*  SETUP INCOMPLETE — this inbxr instance is unclaimed.  *\n` +
        `*  Anyone who reaches it can complete setup and lock     *\n` +
        `*  you out. Open /setup now to configure it.             *\n` +
        `*********************************************************\n`
    );
  }

  await app.prepare();

  const webServer = http.createServer((req, res) => {
    const parsedUrl = parse(req.url || "/", true);
    handle(req, res, parsedUrl);
  });

  webServer.listen(port, hostname, () => {
    console.log(
      `[Web] Martech Inbox UI ready on http://${hostname}:${port} (env: ${
        dev ? "development" : "production"
      })`
    );
  });

  const smtpServer = new SMTPServer({
    authOptional: true,
    disabledCommands: ["STARTTLS"],
    size: 25 * 1024 * 1024, // 25MB max email size
    onConnect(_session, callback) {
      callback();
    },
    onMailFrom(_address, _session, callback) {
      callback();
    },
    onRcptTo(_address, _session, callback) {
      // Catch-all: accept mail for any address
      callback();
    },
    onData(stream, session, callback) {
      const chunks: Buffer[] = [];
      stream.on("data", (chunk: Buffer) => {
        chunks.push(Buffer.from(chunk));
      });
      stream.on("end", async () => {
        try {
          const rawMime = Buffer.concat(chunks);
          const recipients = session.envelope.rcptTo
            .map((r) => r.address)
            .filter(Boolean);

          const headers: Record<string, string> = {
            "content-type": "message/rfc822",
          };
          if (recipients.length > 0) {
            headers["x-envelope-to"] = recipients.join(", ");
          }
          // Settings-store secret (admin-managed) with env fallback so the
          // internal hop keeps working across secret rotations.
          const internalSecret = getWebhookSecret();
          if (internalSecret) {
            headers["x-webhook-secret"] = internalSecret;
          }

          const res = await fetch(`http://127.0.0.1:${port}/api/inbound`, {
            method: "POST",
            headers,
            body: rawMime,
          });

          if (!res.ok) {
            const text = await res.text();
            console.error("[SMTP] Inbound ingestion error:", text);
          } else {
            console.log(
              `[SMTP] Delivered email (${rawMime.length} bytes) for: ${
                recipients.join(", ") || "catch-all"
              }`
            );
          }
          callback();
        } catch (err) {
          console.error("[SMTP] Failed processing incoming mail:", err);
          callback(err as Error);
        }
      });
    },
  });

  smtpServer.on("error", (err: NodeJS.ErrnoException) => {
    if (err.code === "EACCES" && configuredSmtpPort < 1024) {
      const fallbackPort = 2525;
      console.warn(
        `[SMTP] Port ${configuredSmtpPort} requires elevated privileges. Falling back to port ${fallbackPort}...`
      );
      smtpServer.listen(fallbackPort, hostname, () => {
        console.log(
          `[SMTP] Catch-all SMTP server listening on ${hostname}:${fallbackPort}`
        );
      });
      return;
    }
    console.error("[SMTP] Server error:", err);
  });

  smtpServer.listen(configuredSmtpPort, hostname, () => {
    console.log(
      `[SMTP] Catch-all SMTP server listening on ${hostname}:${configuredSmtpPort}`
    );
  });

  // Hourly background sweep: empty Trash per schedule + retention window
  // (settings: cleanup_empty_trash_freq, cleanup_retention_days — see
  // src/lib/mail-cleanup.ts and docs/configuration.md).
  const runCleanupTick = () => {
    try {
      const { trashPurged, trashed } = runMailCleanup();
      if (trashPurged > 0) {
        console.log(
          `[Cleanup] Emptied trash — permanently deleted ${trashPurged} email(s).`
        );
      }
      if (trashed > 0) {
        console.log(
          `[Cleanup] Retention: moved ${trashed} old email(s) to trash.`
        );
      }
    } catch (err) {
      console.error("[Cleanup] Failed running mailbox cleanup:", err);
    }
  };

  runCleanupTick();
  setInterval(runCleanupTick, 60 * 60 * 1000);
}

bootstrap().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
