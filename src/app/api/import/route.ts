import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { requireUser, isResponse, readBody } from "@/lib/api";

export const dynamic = "force-dynamic";

/** Ordered parents-first for INSERTS; deletes iterate the reverse (children first). */
const TABLES: Array<{ key: string; // eslint-disable-next-line @typescript-eslint/no-explicit-any
  table: any }> = [
  { key: "profile", table: schema.profiles },
  { key: "habits", table: schema.habits },
  { key: "rules", table: schema.rules },
  { key: "habitLogs", table: schema.habitLogs },
  { key: "ruleLogs", table: schema.ruleLogs },
  { key: "tasks", table: schema.tasks },
  { key: "events", table: schema.events },
  { key: "workouts", table: schema.workouts },
  { key: "yoga", table: schema.yogaLogs },
  { key: "diary", table: schema.diaryEntries },
  { key: "incomes", table: schema.incomes },
  { key: "expenses", table: schema.expenses },
  { key: "budgets", table: schema.budgets },
  { key: "savings", table: schema.savingsGoals },
];

/** JSON round-trips timestamps as ISO strings; drizzle (mode: date) wants Date objects. */
function reviveTimestamps(row: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(row)) {
    if (typeof v === "string" && /(At|Until)$/.test(k) && /^\d{4}-\d{2}-\d{2}T/.test(v)) {
      out[k] = new Date(v);
    } else {
      out[k] = v;
    }
  }
  return out;
}

/** Restore a backup: replaces all of the user's data with the imported JSON, atomically. */
export async function POST(req: Request) {
  const user = await requireUser();
  if (isResponse(user)) return user;
  const body = await readBody(req);
  const data = (body.data ?? body) as Record<string, unknown>;
  if (!data || typeof data !== "object") {
    return NextResponse.json({ error: "Invalid backup payload" }, { status: 400 });
  }

  const db = await getDb();
  const uid = user.id;
  let restored = 0;

  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await (db as any).transaction(async (tx: any) => {
      // Delete children before parents (reverse of insert order).
      for (const t of [...TABLES].reverse()) {
        await tx.delete(t.table).where(eq(t.table.userId, uid));
      }
      for (const t of TABLES) {
        const rows = data[t.key];
        if (!Array.isArray(rows) || rows.length === 0) continue;

        if (t.key === "profile") {
          const p = rows[0] as Record<string, unknown>;
          if (!p) continue;
          const { userId: _uid, ...rest } = reviveTimestamps(p);
          void _uid;
          await tx
            .insert(t.table)
            .values({ ...rest, userId: uid })
            .onConflictDoUpdate({ target: schema.profiles.userId, set: rest });
          restored++;
          continue;
        }

        // Keep original ids so cross-table references (habit_logs.habit_id,
        // rule_logs.rule_id …) still resolve — all user rows were deleted above.
        const cleaned = rows.map((r: Record<string, unknown>) => {
          const { userId: _uid, ...rest } = reviveTimestamps(r);
          void _uid;
          return { ...rest, userId: uid };
        });
        await tx.insert(t.table).values(cleaned);
        restored += cleaned.length;
      }
    });
  } catch (e) {
    // Transaction rolled back — nothing was deleted.
    return NextResponse.json(
      { error: `Restore failed (no changes were made): ${e instanceof Error ? e.message : "unknown error"}` },
      { status: 400 }
    );
  }

  return NextResponse.json({ ok: true, restored });
}
