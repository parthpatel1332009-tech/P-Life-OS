import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { requireUser, isResponse, readBody } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await requireUser();
  if (isResponse(user)) return user;
  return NextResponse.json({
    item: {
      displayName: user.displayName,
      theme: user.theme,
      autoLockMinutes: user.autoLockMinutes,
      pinEnabled: user.pinEnabled,
      notifications: user.notifications,
      reminders: user.reminders,
    },
  });
}

export async function PATCH(req: Request) {
  const user = await requireUser();
  if (isResponse(user)) return user;
  const body = await readBody(req);
  const values: Record<string, unknown> = {};

  if ("theme" in body) {
    const theme = String(body.theme);
    if (!["light", "dark", "system"].includes(theme)) {
      return NextResponse.json({ error: "theme must be light, dark or system" }, { status: 400 });
    }
    values.theme = theme;
  }
  if ("autoLockMinutes" in body) {
    const m = Number(body.autoLockMinutes);
    if (!Number.isFinite(m) || m < 1 || m > 240) {
      return NextResponse.json({ error: "autoLockMinutes must be between 1 and 240" }, { status: 400 });
    }
    values.autoLockMinutes = Math.round(m);
  }
  if ("displayName" in body) {
    const name = String(body.displayName).trim().slice(0, 60);
    values.displayName = name || "P";
  }
  if ("notifications" in body) values.notifications = body.notifications === true || body.notifications === "true";
  if ("reminders" in body) values.reminders = body.reminders === true || body.reminders === "true";

  if (Object.keys(values).length === 0) {
    return NextResponse.json({ error: "No valid settings provided" }, { status: 400 });
  }

  const db = await getDb();
  const updated = await (db as any)
    .update(schema.users)
    .set(values)
    .where(eq(schema.users.id, user.id))
    .returning();

  return NextResponse.json({
    item: {
      displayName: updated[0].displayName,
      theme: updated[0].theme,
      autoLockMinutes: updated[0].autoLockMinutes,
      pinEnabled: updated[0].pinEnabled,
      notifications: updated[0].notifications,
      reminders: updated[0].reminders,
    },
  });
}
