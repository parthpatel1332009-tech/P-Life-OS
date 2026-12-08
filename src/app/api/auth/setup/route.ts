import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb, getMainUser, schema } from "@/lib/db";
import { hashPin, validPin, resolveAuth, createSession } from "@/lib/auth";
import { readBody } from "@/lib/api";

export const dynamic = "force-dynamic";

/**
 * Set (or change, when already authenticated) the 4-digit PIN and enable the lock.
 * First-time setup is allowed while the lock is off; afterwards a valid session is required.
 */
export async function POST(req: Request) {
  const user = await getMainUser();
  const body = await readBody(req);
  const pin = body.pin;
  const currentPin = body.currentPin;

  if (!validPin(pin)) {
    return NextResponse.json({ error: "PIN must be exactly 4 digits" }, { status: 400 });
  }
  if (pin === "0000" || pin === "1234") {
    return NextResponse.json({ error: "Please choose a less predictable PIN" }, { status: 400 });
  }

  const auth = await resolveAuth();
  const isNewSetup = !user.pinEnabled && !user.pinHash;

  if (!auth.ok && !isNewSetup) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  // Changing an existing PIN requires proving the current PIN.
  if (user.pinEnabled && user.pinHash) {
    const { verifyPin } = await import("@/lib/auth");
    if (!validPin(currentPin) || !verifyPin(currentPin, user.pinHash)) {
      return NextResponse.json({ error: "Current PIN is incorrect" }, { status: 401 });
    }
  }

  const db = await getDb();
  await (db as any)
    .update(schema.users)
    .set({ pinHash: hashPin(pin), pinEnabled: true, failedAttempts: 0, lockedUntil: null })
    .where(eq(schema.users.id, user.id));

  if (!auth.ok) {
    // Establish a session so the user is not immediately re-locked.
    await createSession(user.id, user.autoLockMinutes);
  }
  return NextResponse.json({ ok: true });
}
