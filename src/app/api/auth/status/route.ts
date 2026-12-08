import { NextResponse } from "next/server";
import { getMainUser } from "@/lib/db";
import { resolveAuth, lockRemainingSec } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await getMainUser();
    const auth = await resolveAuth();
    const lockedFor = lockRemainingSec(user);
    return NextResponse.json({
      pinEnabled: user.pinEnabled,
      pinSet: !!user.pinHash,
      authenticated: auth.ok,
      lockedFor,
      autoLockMinutes: user.autoLockMinutes,
      displayName: user.displayName,
      theme: user.theme,
      notifications: user.notifications,
      reminders: user.reminders,
    });
  } catch (err) {
    // Graceful degradation: structured JSON instead of an opaque 500.
    console.error("[P Life OS] /api/auth/status failed:", err);
    return NextResponse.json(
      { error: "db_unavailable", message: "Database unavailable — see server logs." },
      { status: 503 }
    );
  }
}
