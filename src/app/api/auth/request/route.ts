import { NextResponse } from "next/server";
import {
  createAuthChallenge,
  isLoginEmailAllowed,
} from "@/lib/auth";
import { sendLoginEmail } from "@/lib/mailer";
import { getAuthMode, isInitialized } from "@/lib/settings";
import { normalizeUserEmail } from "@/lib/users";

export const dynamic = "force-dynamic";

function resolvePublicOrigin(request: Request): string {
  const forwardedProto = request.headers.get("x-forwarded-proto");
  const forwardedHost =
    request.headers.get("x-forwarded-host") || request.headers.get("host");

  if (forwardedHost) {
    const proto =
      forwardedProto ||
      (forwardedHost.startsWith("localhost") ||
      forwardedHost.startsWith("127.0.0.1")
        ? "http"
        : "https");
    return `${proto}://${forwardedHost}`;
  }

  try {
    return new URL(request.url).origin;
  } catch {
    return "";
  }
}

export async function POST(request: Request) {
  try {
    if (!isInitialized()) {
      return NextResponse.json(
        { error: "Complete the setup wizard first", setupRequired: true },
        { status: 403 }
      );
    }

    if (getAuthMode() !== "otp") {
      return NextResponse.json(
        { error: "Magic-code login is not enabled on this instance." },
        { status: 400 }
      );
    }

    const body = (await request.json()) as {
      email?: string;
      nextPath?: string;
    };

    const normalizedEmail = normalizeUserEmail(body.email || "");
    if (!normalizedEmail) {
      return NextResponse.json(
        {
          error: "Please enter a valid email address.",
        },
        { status: 400 }
      );
    }

    if (!isLoginEmailAllowed(normalizedEmail)) {
      return NextResponse.json(
        {
          error:
            "This email address is not allowed to sign in. Ask your administrator for access.",
        },
        { status: 403 }
      );
    }

    const { code, magicToken, expiresAt } =
      createAuthChallenge(normalizedEmail);

    const origin = resolvePublicOrigin(request);
    const nextPath =
      typeof body.nextPath === "string" && body.nextPath.startsWith("/")
        ? body.nextPath
        : "/";

    const magicUrl = new URL("/api/auth/verify", origin || "http://localhost:3000");
    magicUrl.searchParams.set("token", magicToken);
    if (nextPath !== "/") {
      magicUrl.searchParams.set("next", nextPath);
    }

    const delivery = await sendLoginEmail({
      toEmail: normalizedEmail,
      code,
      magicLinkUrl: magicUrl.toString(),
    });

    return NextResponse.json({
      ok: true,
      email: normalizedEmail,
      expiresAt,
      deliveredVia: delivery.deliveredVia,
      ...(delivery.devCode ? { devCode: delivery.devCode } : {}),
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          (err as Error).message || "Failed to send verification code.",
      },
      { status: 400 }
    );
  }
}
