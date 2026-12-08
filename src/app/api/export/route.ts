import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { requireUser, isResponse } from "@/lib/api";

export const dynamic = "force-dynamic";

const TABLES: Array<{ key: string; // eslint-disable-next-line @typescript-eslint/no-explicit-any
  table: any }> = [
  { key: "habits", table: schema.habits },
  { key: "habitLogs", table: schema.habitLogs },
  { key: "tasks", table: schema.tasks },
  { key: "events", table: schema.events },
  { key: "workouts", table: schema.workouts },
  { key: "yoga", table: schema.yogaLogs },
  { key: "diary", table: schema.diaryEntries },
  { key: "incomes", table: schema.incomes },
  { key: "expenses", table: schema.expenses },
  { key: "budgets", table: schema.budgets },
  { key: "savings", table: schema.savingsGoals },
  { key: "rules", table: schema.rules },
  { key: "ruleLogs", table: schema.ruleLogs },
  { key: "profile", table: schema.profiles },
];

function toCsv(rows: Record<string, unknown>[]): string {
  if (rows.length === 0) return "";
  const cols = Object.keys(rows[0]);
  const esc = (v: unknown) => {
    if (v === null || v === undefined) return "";
    const s = typeof v === "object" ? JSON.stringify(v) : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [cols.join(","), ...rows.map((r) => cols.map((c) => esc(r[c])).join(","))].join("\n");
}

export async function GET(req: Request) {
  const user = await requireUser();
  if (isResponse(user)) return user;
  const url = new URL(req.url);
  const format = url.searchParams.get("format") || "json";
  const entity = url.searchParams.get("entity");
  const db = await getDb();
  const uid = user.id;

  if (format === "csv") {
    const def = TABLES.find((t) => t.key === entity);
    if (!def) return NextResponse.json({ error: `entity must be one of: ${TABLES.map((t) => t.key).join(", ")}` }, { status: 400 });
    const rows = await (db as any).select().from(def.table).where(eq(def.table.userId, uid));
    // profile table uses userId as its key column too
    const csv = toCsv(rows as Record<string, unknown>[]);
    return new NextResponse(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="p-life-os-${entity}-${new Date().toISOString().slice(0, 10)}.csv"`,
      },
    });
  }

  const data: Record<string, unknown> = {};
  for (const t of TABLES) {
    data[t.key] = await (db as any).select().from(t.table).where(eq(t.table.userId, uid));
  }

  const payload = {
    app: "P Life OS",
    version: 1,
    exportedAt: new Date().toISOString(),
    data,
  };

  return new NextResponse(JSON.stringify(payload, null, 2), {
    headers: {
      "Content-Type": "application/json",
      "Content-Disposition": `attachment; filename="p-life-os-backup-${new Date().toISOString().slice(0, 10)}.json"`,
    },
  });
}
