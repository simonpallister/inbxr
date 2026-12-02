import { NextResponse } from "next/server";
import { isInitialized } from "@/lib/settings";
import { getDb } from "@/lib/db";

export const dynamic = "force-dynamic";

/**
 * Go-live check for the setup wizard: reports how many emails exist in total
 * so the wizard can detect the arrival of a test message without exposing
 * any mailbox data before setup is complete.
 */
export async function GET(request: Request) {
  if (isInitialized()) {
    return NextResponse.json(
      { error: "Setup has already been completed" },
      { status: 403 }
    );
  }

  const { searchParams } = new URL(request.url);
  const since = Number(searchParams.get("since") || "0") || 0;

  const row = getDb()
    .prepare("SELECT COUNT(*) AS cnt FROM emails")
    .get() as { cnt: number };

  const total = Number(row?.cnt || 0);
  return NextResponse.json({ total, arrived: total > since });
}
