import { NextResponse } from "next/server";
import {
  attachAdminSessionCookie,
  attachSessionCookie,
  verifyUserPasswordLogin,
} from "@/lib/auth";
import { getAuthMode } from "@/lib/settings";
import { getUserByEmail } from "@/lib/users";

export const dynamic = "force-dynamic";

declare global {
  // eslint-disable-next-line no-var
  var __inbxrLoginAttempts: number[] | undefined;
}

function checkRateLimit(): boolean {
  const now = Date.now();
  const windowMs = 15 * 60 * 1000;
  const recent = (globalThis.__inbxrLoginAttempts || []).filter(
    (ts) => now - ts < windowMs
  );
  globalThis.__inbxrLoginAttempts = recent;
  return recent.length < 20;
}

export async function POST(request: Request) {
  try {
    if (getAuthMode() !== "password") {
      return NextResponse.json(
        { error: "Password login is not enabled on this instance." },
        { status: 400 }
      );
    }

    if (!checkRateLimit()) {
      return NextResponse.json(
        { error: "Too many login attempts. Please wait 15 minutes." },
        { status: 429 }
      );
    }

    const body = (await request.json()) as {
      email?: string;
      password?: string;
    };

    const result = verifyUserPasswordLogin(
      body.email || "",
      body.password || ""
    );

    if (!result.ok) {
      globalThis.__inbxrLoginAttempts = [
        ...(globalThis.__inbxrLoginAttempts || []),
        Date.now(),
      ];
      return NextResponse.json({ error: result.error }, { status: 401 });
    }

    globalThis.__inbxrLoginAttempts = [];

    const response = NextResponse.json({
      ok: true,
      authenticated: true,
      email: result.email,
    });
    // An admin signing in through the normal login is already unlocked in the admin console
    const user = getUserByEmail(result.email);
    if (user?.role === "admin") {
      attachAdminSessionCookie(response, result.email);
    }

    return attachSessionCookie(response, result.email);
  } catch (err) {
    return NextResponse.json(
      { error: (err as Error).message || "Login failed" },
      { status: 400 }
    );
  }
}
