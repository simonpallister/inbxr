import { NextResponse } from "next/server";
import { requireAdminAuth } from "@/lib/auth";
import { deleteUser, getUserById, updateUser } from "@/lib/users";

export const dynamic = "force-dynamic";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function PATCH(request: Request, context: RouteContext) {
  const auth = requireAdminAuth(request);
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const { id } = await context.params;
    const body = (await request.json()) as {
      password?: string | null;
      role?: string;
      otpEnabled?: boolean;
      disabled?: boolean;
    };

    // Guard: an admin cannot demote or disable their own account into a
    // lockout (checked downstream by delete/promote guards).
    const existing = getUserById(id);
    if (!existing) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    if (
      auth.session.email !== "env-admin" &&
      existing.email === auth.session.email &&
      (body.role === "user" || body.disabled === true)
    ) {
      return NextResponse.json(
        { error: "You cannot demote or disable your own admin account." },
        { status: 400 }
      );
    }

    const user = updateUser(id, {
      password:
        body.password === undefined
          ? undefined
          : body.password
            ? body.password
            : null,
      role: body.role === "admin" ? "admin" : body.role === "user" ? "user" : undefined,
      otpEnabled:
        typeof body.otpEnabled === "boolean" ? body.otpEnabled : undefined,
      disabled:
        typeof body.disabled === "boolean" ? body.disabled : undefined,
    });

    return NextResponse.json({ ok: true, user });
  } catch (err) {
    return NextResponse.json(
      { error: (err as Error).message || "Failed to update user" },
      { status: 400 }
    );
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  const auth = requireAdminAuth(request);
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const { id } = await context.params;

    const existing = getUserById(id);
    if (existing && auth.session.email === existing.email) {
      return NextResponse.json(
        { error: "You cannot delete your own account." },
        { status: 400 }
      );
    }

    deleteUser(id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: (err as Error).message || "Failed to delete user" },
      { status: 400 }
    );
  }
}
