import { NextResponse } from "next/server";
import { requireAdminAuth } from "@/lib/auth";
import { getWebhookSecret } from "@/lib/settings";

export const dynamic = "force-dynamic";

/** Returns the webhook ingestion secret for admin display. */
export async function GET(request: Request) {
  const auth = requireAdminAuth(request);
  if (auth.errorResponse) return auth.errorResponse;

  return NextResponse.json({ secret: getWebhookSecret() });
}
