import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getRuntimeConfig } from "@/lib/settings";

export const dynamic = "force-dynamic";

export async function GET() {
  let dbOk = false;
  try {
    getDb().prepare("SELECT 1").get();
    dbOk = true;
  } catch {
    dbOk = false;
  }

  const config = getRuntimeConfig();

  return NextResponse.json(
    {
      status: dbOk ? "ok" : "degraded",
      uptimeSeconds: Math.floor(process.uptime()),
      database: dbOk ? "ok" : "error",
      initialized: config.initialized,
      authMode: config.authMode,
      smtpConfigured: Boolean(config.smtp),
      timestamp: new Date().toISOString(),
    },
    { status: dbOk ? 200 : 503 }
  );
}
