import { NextResponse } from "next/server";
import { getMainUser, getDb, schema } from "@/lib/db";
import { eq } from "drizzle-orm";
import {
  verifyPin,
  validPin,
  registerFailedAttempt,
  clearFailedAttempts,
  lockRemainingSec,
  createSession,
} from "@/lib/auth";
import { readBody } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const user = await getMainUser();
  const body = await readBody(req);
  const pin = body.pin;

  const remaining = lockRemainingSec(user);
  if (remaining > 0) {
    return NextResponse.json(
      { error: "Too many attempts. Try again later.", lockedFor: remaining },
      { status: 423 }
    );
  }

  if (!user.pinEnabled) {
    return NextResponse.json({ ok: true, alreadyOpen: true });
  }

  if (!validPin(pin)) {
    return NextResponse.json({ error: "Enter your 4-digit PIN" }, { status: 400 });
  }

  if (!user.pinHash || !verifyPin(pin, user.pinHash)) {
    const { retryAfter, locked } = await registerFailedAttempt(user);
    const attemptsLeft = Math.max(0, 5 - (user.failedAttempts + 1));
    return NextResponse.json(
      {
        error: locked ? "Too many attempts. The app is temporarily locked." : "Incorrect PIN",
        attemptsLeft,
        lockedFor: retryAfter,
      },
      { status: locked ? 423 : 401 }
    );
  }

  await clearFailedAttempts(user);
  await createSession(user.id, user.autoLockMinutes);
  const db = await getDb();
  const fresh = await (db as any).select().from(schema.users).where(eq(schema.users.id, user.id)).limit(1);
  return NextResponse.json({ ok: true, autoLockMinutes: fresh[0]?.autoLockMinutes ?? user.autoLockMinutes });
}
