import crypto from "node:crypto";
import { getDb } from "@/lib/db";
import { getOtpDomain } from "@/lib/settings";

export interface UserRecord {
  id: string;
  email: string;
  passwordHash: string | null; // null => OTP/allowlist-only account
  role: "admin" | "user";
  otpEnabled: boolean;
  disabled: boolean;
  createdAt: string;
}

export interface SafeUser {
  id: string;
  email: string;
  role: "admin" | "user";
  hasPassword: boolean;
  otpEnabled: boolean;
  disabled: boolean;
  createdAt: string;
}

const SCRYPT_KEYLEN = 64;

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto
    .scryptSync(password, salt, SCRYPT_KEYLEN)
    .toString("hex");
  return `scrypt$${salt}$${derived}`;
}

export function verifyPasswordHash(password: string, stored: string): boolean {
  try {
    const [algo, salt, digest] = stored.split("$");
    if (algo !== "scrypt" || !salt || !digest) return false;
    const derived = crypto.scryptSync(password, salt, SCRYPT_KEYLEN);
    const expected = Buffer.from(digest, "hex");
    return (
      derived.length === expected.length &&
      crypto.timingSafeEqual(derived, expected)
    );
  } catch {
    return false;
  }
}

export function normalizeUserEmail(input: string): string | null {
  const raw = input.trim().toLowerCase();
  if (!raw) return null;
  const parts = raw.split("@");
  if (parts.length !== 2) return null;
  const [localPart, domainPart] = parts;
  if (!localPart || !domainPart || !domainPart.includes(".")) return null;
  if (!/^[a-z0-9._+-]{1,64}$/.test(localPart)) return null;
  if (!/^[a-z0-9.-]{1,253}$/.test(domainPart)) return null;
  return `${localPart}@${domainPart}`;
}

function mapRow(row: Record<string, unknown>): UserRecord {
  return {
    id: String(row.id),
    email: String(row.email),
    passwordHash: row.password_hash ? String(row.password_hash) : null,
    role: row.role === "admin" ? "admin" : "user",
    otpEnabled: Boolean(row.otp_enabled),
    disabled: Boolean(row.disabled),
    createdAt: String(row.created_at),
  };
}

function toSafe(user: UserRecord): SafeUser {
  return {
    id: user.id,
    email: user.email,
    role: user.role,
    hasPassword: Boolean(user.passwordHash),
    otpEnabled: user.otpEnabled,
    disabled: user.disabled,
    createdAt: user.createdAt,
  };
}

export function listUsers(): SafeUser[] {
  const rows = getDb()
    .prepare("SELECT * FROM users ORDER BY role ASC, created_at ASC")
    .all() as Array<Record<string, unknown>>;
  return rows.map(mapRow).map(toSafe);
}

export function getUserByEmail(email: string): UserRecord | null {
  const clean = normalizeUserEmail(email);
  if (!clean) return null;
  const row = getDb()
    .prepare("SELECT * FROM users WHERE email = ?")
    .get(clean) as Record<string, unknown> | undefined;
  return row ? mapRow(row) : null;
}

export function getUserById(id: string): UserRecord | null {
  const row = getDb()
    .prepare("SELECT * FROM users WHERE id = ?")
    .get(id) as Record<string, unknown> | undefined;
  return row ? mapRow(row) : null;
}

export interface CreateUserInput {
  email: string;
  password?: string | null;
  role?: "admin" | "user";
  otpEnabled?: boolean;
}

export function createUser(input: CreateUserInput): SafeUser {
  const email = normalizeUserEmail(input.email);
  if (!email) throw new Error("Enter a valid email address");

  const db = getDb();
  const existing = db
    .prepare("SELECT id FROM users WHERE email = ?")
    .get(email);
  if (existing) throw new Error("A user with this email already exists");

  if (input.password && input.password.length < 8) {
    throw new Error("Password must be at least 8 characters");
  }

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO users (id, email, password_hash, role, otp_enabled, disabled, created_at)
     VALUES (?, ?, ?, ?, ?, 0, ?)`
  ).run(
    id,
    email,
    input.password ? hashPassword(input.password) : null,
    input.role === "admin" ? "admin" : "user",
    input.otpEnabled ? 1 : 0,
    now
  );

  const created = getUserById(id);
  if (!created) throw new Error("Failed to create user");
  return toSafe(created);
}

export interface UpdateUserInput {
  password?: string | null; // null clears password, undefined leaves as-is
  role?: "admin" | "user";
  otpEnabled?: boolean;
  disabled?: boolean;
}

export function updateUser(id: string, updates: UpdateUserInput): SafeUser {
  const existing = getUserById(id);
  if (!existing) throw new Error("User not found");

  if (typeof updates.password === "string") {
    if (updates.password.length < 8) {
      throw new Error("Password must be at least 8 characters");
    }
  }

  const sets: string[] = [];
  const params: Array<string | number | null> = [];

  if (updates.password !== undefined) {
    sets.push("password_hash = ?");
    params.push(
      updates.password ? hashPassword(updates.password) : null
    );
  }
  if (updates.role) {
    sets.push("role = ?");
    params.push(updates.role);
  }
  if (typeof updates.otpEnabled === "boolean") {
    sets.push("otp_enabled = ?");
    params.push(updates.otpEnabled ? 1 : 0);
  }
  if (typeof updates.disabled === "boolean") {
    sets.push("disabled = ?");
    params.push(updates.disabled ? 1 : 0);
  }

  if (sets.length > 0) {
    params.push(id);
    getDb()
      .prepare(`UPDATE users SET ${sets.join(", ")} WHERE id = ?`)
      .run(...params);
  }

  const updated = getUserById(id);
  if (!updated) throw new Error("User not found");
  return toSafe(updated);
}

export function deleteUser(id: string): void {
  const existing = getUserById(id);
  if (!existing) throw new Error("User not found");

  const adminCount = Number(
    (
      getDb()
        .prepare("SELECT COUNT(*) AS cnt FROM users WHERE role = 'admin'")
        .get() as { cnt: number }
    )?.cnt || 0
  );

  if (existing.role === "admin" && adminCount <= 1) {
    throw new Error(
      "Cannot delete the last admin. Promote another user to admin first."
    );
  }

  getDb().prepare("DELETE FROM users WHERE id = ?").run(id);
}

export function countAdmins(): number {
  const row = getDb()
    .prepare("SELECT COUNT(*) AS cnt FROM users WHERE role = 'admin' AND disabled = 0")
    .get() as { cnt: number };
  return Number(row?.cnt || 0);
}

/**
 * Can this email sign in via OTP (magic code/link)? True when the email is on
 * the domain-wide allowlist or has an explicit user record with OTP enabled.
 */
export function isOtpAllowed(email: string): boolean {
  const clean = normalizeUserEmail(email);
  if (!clean) return false;

  const otpDomain = getOtpDomain();
  if (otpDomain && clean.endsWith(`@${otpDomain}`)) return true;

  const user = getUserByEmail(clean);
  if (!user) return false;
  if (user.disabled) return false;
  return user.role === "admin" || user.otpEnabled;
}
