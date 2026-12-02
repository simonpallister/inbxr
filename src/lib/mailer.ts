import nodemailer from "nodemailer";
import type { Transporter } from "nodemailer";
import { getSmtpConfig, type SmtpConfig } from "@/lib/settings";

export interface SendLoginEmailInput {
  toEmail: string;
  code: string;
  magicLinkUrl: string;
}

export interface SendLoginEmailResult {
  deliveredVia: "smtp" | "dev-console";
  devCode?: string;
  messageId?: string;
}

function buildLoginEmailHtml(input: SendLoginEmailInput): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Sign in to inbxr</title>
</head>
<body style="margin:0;padding:0;background-color:#f0f4f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1f1f1f;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:36px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:480px;background-color:#ffffff;border-radius:24px;border:1px solid #e1e5ea;padding:32px;">
          <tr>
            <td>
              <div style="margin-bottom:20px;">
                <span style="display:inline-block;background-color:#0b57d0;color:#ffffff;font-weight:700;font-size:16px;padding:8px 14px;border-radius:10px;letter-spacing:-0.3px;">inbxr</span>
              </div>
              <h1 style="margin:0 0 10px;font-size:22px;font-weight:600;color:#1f1f1f;">Your verification code</h1>
              <p style="margin:0 0 24px;font-size:14px;line-height:1.5;color:#444746;">
                Enter this 6-digit code on the inbxr sign-in screen to unlock the demo webmail environment for 90 days:
              </p>
              <div style="background-color:#f8fafd;border:1px solid #d3e3fd;border-radius:16px;padding:18px;text-align:center;margin-bottom:24px;">
                <span style="font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;font-size:32px;font-weight:700;letter-spacing:8px;color:#0b57d0;">${input.code}</span>
              </div>
              <p style="margin:0 0 16px;font-size:14px;line-height:1.5;color:#444746;">
                Or sign in immediately with one click:
              </p>
              <div style="margin-bottom:24px;">
                <a href="${input.magicLinkUrl}" style="display:inline-block;background-color:#0b57d0;color:#ffffff;text-decoration:none;font-size:14px;font-weight:600;padding:12px 24px;border-radius:999px;">Unlock inbxr</a>
              </div>
              <p style="margin:0;font-size:12px;line-height:1.5;color:#5f6368;border-top:1px solid #e1e5ea;padding-top:16px;">
                This code expires in 10 minutes. Requested for <strong>${input.toEmail}</strong>. If you didn't request this, you can safely ignore this email.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

function buildLoginEmailPlainText(input: SendLoginEmailInput): string {
  return [
    `Your inbxr verification code is: ${input.code}`,
    "",
    `Or click this link to sign in immediately:`,
    input.magicLinkUrl,
    "",
    `This code expires in 10 minutes and unlocks your browser for 90 days.`,
  ].join("\n");
}

function createTransport(config: SmtpConfig): Transporter {
  return nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.secure,
    auth:
      config.user && config.pass
        ? { user: config.user, pass: config.pass }
        : undefined,
    connectionTimeout: 12_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
  });
}

export async function verifySmtpConnection(): Promise<{ ok: true } | { ok: false; error: string }> {
  const config = getSmtpConfig();
  if (!config) {
    return { ok: false, error: "SMTP is not configured" };
  }
  try {
    await createTransport(config).verify();
    return { ok: true };
  } catch (err) {
    return { ok: false, error: (err as Error).message || "SMTP connection failed" };
  }
}

export async function sendTestEmail(
  toEmail: string
): Promise<{ ok: true; messageId: string } | { ok: false; error: string }> {
  const config = getSmtpConfig();
  if (!config) {
    return {
      ok: false,
      error:
        "SMTP is not configured. Set SMTP_HOST/SMTP_OUT_PORT/SMTP_USER/SMTP_PASS or configure it in the admin settings.",
    };
  }

  try {
    const info = await createTransport(config).sendMail({
      from: config.from,
      to: toEmail,
      subject: "inbxr SMTP test",
      text: "This is a test message from your inbxr instance. If you received it, magic-link delivery is working.",
      html: `<div style="font-family:sans-serif;padding:24px;"><h2 style="margin:0 0 8px;">inbxr SMTP test</h2><p style="color:#444;margin:0;">If you received this message, magic-link delivery is working.</p></div>`,
    });
    return { ok: true, messageId: info.messageId || "sent" };
  } catch (err) {
    return { ok: false, error: (err as Error).message || "SMTP send failed" };
  }
}

export async function sendLoginEmail(
  input: SendLoginEmailInput
): Promise<SendLoginEmailResult> {
  const config = getSmtpConfig();

  if (!config) {
    // No SMTP configured: log the code for local development. In production
    // this is a hard error so codes are never silently swallowed.
    console.log(
      `\n=========================================================\n` +
        `[Auth] Login code for ${input.toEmail}: ${input.code}\n` +
        `[Auth] Magic link: ${input.magicLinkUrl}\n` +
        `[Auth] (SMTP is not configured — configure it in the setup wizard,\n` +
        `[Auth]  admin settings, or via SMTP_* environment variables.)\n` +
        `=========================================================\n`
    );

    if (process.env.NODE_ENV === "production") {
      throw new Error(
        "SMTP is not configured. Set SMTP_HOST/SMTP_PORT/SMTP_USER/SMTP_PASS (or configure it in the admin settings) to deliver verification emails."
      );
    }

    return { deliveredVia: "dev-console", devCode: input.code };
  }

  try {
    const info = await createTransport(config).sendMail({
      from: config.from,
      to: input.toEmail,
      subject: `${input.code} is your inbxr verification code`,
      html: buildLoginEmailHtml(input),
      text: buildLoginEmailPlainText(input),
    });

    return {
      deliveredVia: "smtp",
      messageId: info.messageId,
    };
  } catch (err) {
    console.error("[Auth] SMTP send failed:", (err as Error).message);
    throw new Error(
      `Failed to send verification email via SMTP: ${(err as Error).message}`
    );
  }
}
