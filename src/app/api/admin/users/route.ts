import { NextResponse } from "next/server";
import { requireAdminAuth } from "@/lib/auth";
import { createUser, listUsers } from "@/lib/users";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = requireAdminAuth(request);
  if (auth.errorResponse) return auth.errorResponse;

  return NextResponse.json({ users: listUsers() });
}

export async function POST(request: Request) {
  const auth = requireAdminAuth(request);
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const body = (await request.json()) as {
      email?: string;
      password?: string;
      role?: string;
      otpEnabled?: boolean;
    };

    const user = createUser({
      email: body.email || "",
      password: body.password ? body.password : null,
      role: body.role === "admin" ? "admin" : "user",
      otpEnabled: Boolean(body.otpEnabled),
    });

    return NextResponse.json({ ok: true, user });
  } catch (err) {
    return NextResponse.json(
      { error: (err as Error).message || "Failed to create user" },
      { status: 400 }
    );
  }
}
