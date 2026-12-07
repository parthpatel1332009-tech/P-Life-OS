import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb, getMainUser, schema } from "@/lib/db";
import { hashPin, verifyPin, validPin, currentUser } from "@/lib/auth";
import { readBody } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Authentication required" }, { status: 401 });

  const body = await readBody(req);
  const { currentPin, newPin } = body;

  if (!validPin(newPin)) {
    return NextResponse.json({ error: "New PIN must be exactly 4 digits" }, { status: 400 });
  }
  if (newPin === "0000" || newPin === "1234") {
    return NextResponse.json({ error: "Please choose a less predictable PIN" }, { status: 400 });
  }
  if (user.pinHash && (!validPin(currentPin) || !verifyPin(currentPin, user.pinHash))) {
    return NextResponse.json({ error: "Current PIN is incorrect" }, { status: 401 });
  }

  const db = await getDb();
  await (db as any)
    .update(schema.users)
    .set({ pinHash: hashPin(newPin), pinEnabled: true, failedAttempts: 0, lockedUntil: null })
    .where(eq(schema.users.id, user.id));

  return NextResponse.json({ ok: true });
}

/** Disable the PIN lock entirely (requires current PIN). */
export async function DELETE(req: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Authentication required" }, { status: 401 });

  const body = await readBody(req);
  const { currentPin } = body;
  if (user.pinHash && (!validPin(currentPin) || !verifyPin(currentPin, user.pinHash))) {
    return NextResponse.json({ error: "PIN is incorrect" }, { status: 401 });
  }

  const db = await getDb();
  await (db as any)
    .update(schema.users)
    .set({ pinEnabled: false, failedAttempts: 0, lockedUntil: null })
    .where(eq(schema.users.id, user.id));
  return NextResponse.json({ ok: true });
}
