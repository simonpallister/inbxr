import { NextResponse } from "next/server";
import { requireAdminAuth } from "@/lib/auth";
import { sendTestEmail } from "@/lib/mailer";

export const dynamic = "force-dynamic";

/**
 * Admin SMTP test. With a `to` address, sends a real test email through the
 * configured relay; without one, verifies the connection only.
 */
export async function POST(request: Request) {
  const auth = requireAdminAuth(request);
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const body = (await request.json().catch(() => ({}))) as { to?: string };
    const to = (body.to || "").trim();

    if (!to) {
      const { verifySmtpConnection } = await import("@/lib/mailer");
      const result = await verifySmtpConnection();
      if (!result.ok) {
        return NextResponse.json({ error: result.error }, { status: 400 });
      }
      return NextResponse.json({ ok: true, mode: "connection" });
    }

    const result = await sendTestEmail(to);
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: 400 });
    }
    return NextResponse.json({ ok: true, mode: "send" });
  } catch (err) {
    return NextResponse.json(
      { error: (err as Error).message || "SMTP test failed" },
      { status: 400 }
    );
  }
}
