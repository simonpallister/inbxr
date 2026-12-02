import { NextResponse } from "next/server";
import { isInitialized } from "@/lib/settings";
import { createUser, countAdmins } from "@/lib/users";
import {
  AUTH_MODES,
  RECEIVE_METHODS,
  getPublicRuntimeConfig,
  setSetting,
  type AuthMode,
  type ReceiveMethod,
} from "@/lib/settings";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({
    ...getPublicRuntimeConfig(),
  });
}

interface SetupPayload {
  adminEmail?: string;
  adminPassword?: string;
  authMode?: string;
  otpDomain?: string;
  mailDomain?: string;
  receiveMethod?: string;
  webhookSecret?: string;
  smtp?: {
    host?: string;
    port?: number | string;
    secure?: boolean;
    user?: string;
    pass?: string;
    from?: string;
  };
}

function normalizeDomain(raw: string): string | null {
  const clean = raw
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/^@/, "")
    .replace(/\/.*$/, "")
    .replace(/\.$/, "");
  if (!clean || !clean.includes(".")) return null;
  if (!/^[a-z0-9.-]{1,253}$/.test(clean)) return null;
  return clean;
}

export async function POST(request: Request) {
  try {
    if (isInitialized()) {
      return NextResponse.json(
        { error: "Setup has already been completed. Use the admin console to change settings." },
        { status: 403 }
      );
    }

    const body = (await request.json()) as SetupPayload;

    const authMode = AUTH_MODES.includes((body.authMode || "") as AuthMode)
      ? (body.authMode as AuthMode)
      : null;
    if (!authMode) {
      return NextResponse.json(
        { error: "Choose a valid authentication mode." },
        { status: 400 }
      );
    }

    const receiveMethod = RECEIVE_METHODS.includes(
      (body.receiveMethod || "") as ReceiveMethod
    )
      ? (body.receiveMethod as ReceiveMethod)
      : "mx";

    const mailDomain = normalizeDomain(body.mailDomain || "");
    if (!mailDomain) {
      return NextResponse.json(
        { error: "Enter a valid domain name (e.g. yourdomain.com)." },
        { status: 400 }
      );
    }

    const adminEmail = (body.adminEmail || "").trim().toLowerCase();
    const adminPassword = body.adminPassword || "";
    if (!adminEmail || adminPassword.length < 8) {
      return NextResponse.json(
        {
          error:
            "An admin email and a password of at least 8 characters are required.",
        },
        { status: 400 }
      );
    }

    // 1. Persist domain & routing configuration.
    setSetting("mail_domain", mailDomain);
    setSetting("receive_method", receiveMethod);
    if (receiveMethod === "webhook") {
      const secret =
        (body.webhookSecret || "").trim() ||
        crypto.randomUUID().replace(/-/g, "");
      setSetting("webhook_secret", secret);
    }

    // 2. Create the bootstrap admin account.
    createUser({
      email: adminEmail,
      password: adminPassword,
      role: "admin",
      otpEnabled: true,
    });

    // 3. Persist the chosen authentication configuration.
    setSetting("auth_mode", authMode);

    const otpDomain = (body.otpDomain || "").trim().toLowerCase();
    setSetting("otp_domain", otpDomain);

    if (body.smtp && (body.smtp.host || "").trim()) {
      setSetting("smtp_host", (body.smtp.host || "").trim());
      setSetting("smtp_out_port", String(Number(body.smtp.port || 587) || 587));
      setSetting("smtp_secure", body.smtp.secure ? "true" : "false");
      setSetting("smtp_user", (body.smtp.user || "").trim());
      setSetting("smtp_pass", body.smtp.pass || "");
      setSetting("smtp_from", (body.smtp.from || "").trim());
    }

    // 4. Mark the instance as initialized. This switches off setup mode and
    // any pre-setup open access.
    setSetting("initialized", "1");

    return NextResponse.json({
      ok: true,
      adminCount: countAdmins(),
      mailDomain,
      receiveMethod,
    });
  } catch (err) {
    return NextResponse.json(
      { error: (err as Error).message || "Setup failed" },
      { status: 400 }
    );
  }
}
