import { NextResponse } from "next/server";
import { isInitialized } from "@/lib/settings";
import { sendTestEmail } from "@/lib/mailer";

export const dynamic = "force-dynamic";

/**
 * Setup-wizard SMTP test: sends a real email through the configured relay.
 * Pre-setup only; the admin console uses /api/admin/settings/test-smtp.
 */
export async function POST(request: Request) {
  if (isInitialized()) {
    return NextResponse.json(
      { error: "Setup has already been completed" },
      { status: 403 }
    );
  }

  try {
    const body = (await request.json()) as { to?: string };
    const to = (body.to || "").trim();
    if (!to) {
      return NextResponse.json(
        { error: "Enter a recipient address for the test email." },
        { status: 400 }
      );
    }

    const result = await sendTestEmail(to);
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: 400 });
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: (err as Error).message || "SMTP test failed" },
      { status: 400 }
    );
  }
}
