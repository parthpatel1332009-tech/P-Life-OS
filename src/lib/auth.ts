import { createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { eq, lt } from "drizzle-orm";
import { getDb, getMainUser, schema } from "./db";

const SESSION_COOKIE = "plos_session";
const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;

/* ───────────────────────── PIN hashing ───────────────────────── */

export function hashPin(pin: string): string {
  const salt = randomBytes(16).toString("base64");
  const hash = scryptSync(pin, salt, 64, { N: SCRYPT_N, r: SCRYPT_R, p: SCRYPT_P }).toString("base64");
  return `scrypt$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${salt}$${hash}`;
}

export function verifyPin(pin: string, stored: string | null): boolean {
  if (!stored) return false;
  const parts = stored.split("$");
  if (parts.length !== 6 || parts[0] !== "scrypt") return false;
  const [, n, r, p, salt, expected] = parts;
  try {
    const actual = scryptSync(pin, salt, 64, { N: +n, r: +r, p: +p });
    const expectedBuf = Buffer.from(expected, "base64");
    return actual.length === expectedBuf.length && timingSafeEqual(actual, expectedBuf);
  } catch {
    return false;
  }
}

export function validPin(pin: unknown): pin is string {
  return typeof pin === "string" && /^\d{4}$/.test(pin);
}

/* ───────────────────────── sessions ───────────────────────── */

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export async function createSession(userId: string, autoLockMinutes: number): Promise<string> {
  const db = await getDb();
  const token = randomBytes(32).toString("hex");
  const minutes = Math.max(1, autoLockMinutes || 15);
  const expiresAt = new Date(Date.now() + minutes * 60_000);
  await (db as any)
    .insert(schema.sessions)
    .values({ tokenHash: hashToken(token), userId, expiresAt, lastSeenAt: new Date() });
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
  return token;
}

export async function destroySession(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) {
    try {
      const db = await getDb();
      await (db as any)
        .delete(schema.sessions)
        .where(eq(schema.sessions.tokenHash, hashToken(token)));
    } catch {
      /* ignore */
    }
  }
  jar.delete(SESSION_COOKIE);
}

export type AuthResult =
  | { ok: true; user: schema.User }
  | { ok: false; reason: "no_session" | "expired" | "pin_disabled" };

/**
 * Resolve the current request's identity.
 * When PIN lock is disabled the single user is returned without a session.
 * When enabled, a valid, non-expired session (sliding expiry) is required.
 */
export async function resolveAuth(): Promise<AuthResult> {
  const db = await getDb();
  const user = await getMainUser();

  if (!user.pinEnabled) return { ok: true, user };

  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return { ok: false, reason: "no_session" };

  const tokenHash = hashToken(token);
  const rows = await (db as any)
    .select()
    .from(schema.sessions)
    .where(eq(schema.sessions.tokenHash, tokenHash))
    .limit(1);
  if (rows.length === 0) return { ok: false, reason: "no_session" };

  const session = rows[0];
  const now = Date.now();
  if (new Date(session.expiresAt).getTime() <= now) {
    await (db as any).delete(schema.sessions).where(eq(schema.sessions.id, session.id));
    return { ok: false, reason: "expired" };
  }

  // Sliding expiry: extend at most once a minute to avoid write amplification.
  const minutes = Math.max(1, user.autoLockMinutes || 15);
  if (now - new Date(session.lastSeenAt).getTime() > 60_000) {
    await (db as any)
      .update(schema.sessions)
      .set({
        lastSeenAt: new Date(now),
        expiresAt: new Date(now + minutes * 60_000),
      })
      .where(eq(schema.sessions.id, session.id));
  }

  return { ok: true, user };
}

/** For API routes: throws nothing, returns user or null. */
export async function currentUser(): Promise<schema.User | null> {
  const res = await resolveAuth();
  return res.ok ? res.user : null;
}

/* ───────────────────────── lockout ───────────────────────── */

export const MAX_ATTEMPTS = 5;

export type UnlockOutcome =
  | { status: "ok" }
  | { status: "wrong"; attemptsLeft: number }
  | { status: "locked"; retryAfter: number };

export async function registerFailedAttempt(user: schema.User): Promise<{ retryAfter: number; locked: boolean }> {
  const db = await getDb();
  const attempts = user.failedAttempts + 1;
  let lockedUntil: Date | null = null;
  if (attempts >= MAX_ATTEMPTS) {
    const over = attempts - MAX_ATTEMPTS;
    const seconds = Math.min(30 * Math.pow(2, over), 900);
    lockedUntil = new Date(Date.now() + seconds * 1000);
  }
  await (db as any)
    .update(schema.users)
    .set({ failedAttempts: attempts, lockedUntil })
    .where(eq(schema.users.id, user.id));
  return { retryAfter: lockedUntil ? Math.ceil((lockedUntil.getTime() - Date.now()) / 1000) : 0, locked: !!lockedUntil };
}

export async function clearFailedAttempts(user: schema.User): Promise<void> {
  const db = await getDb();
  await (db as any)
    .update(schema.users)
    .set({ failedAttempts: 0, lockedUntil: null })
    .where(eq(schema.users.id, user.id));
}

export function lockRemainingSec(user: schema.User): number {
  if (!user.lockedUntil) return 0;
  const left = Math.ceil((new Date(user.lockedUntil).getTime() - Date.now()) / 1000);
  return left > 0 ? left : 0;
}

/** Prune expired sessions (called opportunistically). */
export async function pruneSessions(): Promise<void> {
  try {
    const db = await getDb();
    await (db as any).delete(schema.sessions).where(lt(schema.sessions.expiresAt, new Date()));
  } catch {
    /* ignore */
  }
}

export { SESSION_COOKIE };
