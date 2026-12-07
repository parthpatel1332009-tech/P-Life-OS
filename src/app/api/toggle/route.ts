import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { requireUser, isResponse, readBody } from "@/lib/api";

export const dynamic = "force-dynamic";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Toggle daily check-ins: habit logs, rule logs, workout/yoga completion.
 * Body: { kind: "habit" | "rule" | "workout" | "yoga", id, date?, done }
 */
export async function POST(req: Request) {
  const user = await requireUser();
  if (isResponse(user)) return user;
  const body = await readBody(req);
  const kind = body.kind;
  const id = String(body.id ?? "");
  const date = String(body.date ?? new Date().toISOString().slice(0, 10));
  const done = body.done !== undefined ? body.done === true || body.done === "true" : true;

  if (!id) return NextResponse.json({ error: "id is required" }, { status: 400 });
  if (!DATE_RE.test(date)) return NextResponse.json({ error: "Invalid date" }, { status: 400 });

  const db = await getDb();

  if (kind === "habit") {
    const found = await (db as any)
      .select()
      .from(schema.habits)
      .where(and(eq(schema.habits.id, id), eq(schema.habits.userId, user.id)))
      .limit(1);
    if (found.length === 0) return NextResponse.json({ error: "Habit not found" }, { status: 404 });

    if (done) {
      // Upsert so re-checking never creates duplicates.
      const existing = await (db as any)
        .select()
        .from(schema.habitLogs)
        .where(and(eq(schema.habitLogs.habitId, id), eq(schema.habitLogs.date, date)))
        .limit(1);
      if (existing.length === 0) {
        await (db as any)
          .insert(schema.habitLogs)
          .values({ userId: user.id, habitId: id, date, completedAt: new Date() });
      }
    } else {
      await (db as any)
        .delete(schema.habitLogs)
        .where(and(eq(schema.habitLogs.habitId, id), eq(schema.habitLogs.date, date)));
    }
    return NextResponse.json({ ok: true, done });
  }

  if (kind === "rule") {
    const found = await (db as any)
      .select()
      .from(schema.rules)
      .where(and(eq(schema.rules.id, id), eq(schema.rules.userId, user.id)))
      .limit(1);
    if (found.length === 0) return NextResponse.json({ error: "Rule not found" }, { status: 404 });

    if (done) {
      const existing = await (db as any)
        .select()
        .from(schema.ruleLogs)
        .where(and(eq(schema.ruleLogs.ruleId, id), eq(schema.ruleLogs.date, date)))
        .limit(1);
      if (existing.length === 0) {
        await (db as any)
          .insert(schema.ruleLogs)
          .values({ userId: user.id, ruleId: id, date, followedAt: new Date() });
      }
    } else {
      await (db as any)
        .delete(schema.ruleLogs)
        .where(and(eq(schema.ruleLogs.ruleId, id), eq(schema.ruleLogs.date, date)));
    }
    return NextResponse.json({ ok: true, done });
  }

  if (kind === "workout" || kind === "yoga") {
    const table = kind === "workout" ? schema.workouts : schema.yogaLogs;
    const found = await (db as any)
      .select()
      .from(table)
      .where(and(eq(table.id, id), eq(table.userId, user.id)))
      .limit(1);
    if (found.length === 0) return NextResponse.json({ error: "Not found" }, { status: 404 });
    const updated = await (db as any)
      .update(table)
      .set({ done })
      .where(eq(table.id, id))
      .returning();
    return NextResponse.json({ ok: true, item: updated[0] });
  }

  return NextResponse.json({ error: "Unknown kind" }, { status: 400 });
}
