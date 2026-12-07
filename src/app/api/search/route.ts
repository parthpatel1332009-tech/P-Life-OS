import { NextResponse } from "next/server";
import { and, eq, or, ilike, sql } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { requireUser, isResponse } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const user = await requireUser();
  if (isResponse(user)) return user;
  const q = new URL(req.url).searchParams.get("q")?.trim() ?? "";
  if (q.length < 2) return NextResponse.json({ items: [] });

  const db = await getDb();
  const uid = user.id;
  const pattern = `%${q}%`;
  const results: Array<{ type: string; title: string; subtitle: string; href: string }> = [];

  const push = (rows: any[], type: string, titleFn: any, subFn: any, href: string) => {
    for (const r of rows.slice(0, 5)) {
      results.push({ type, title: titleFn(r), subtitle: subFn(r), href });
    }
  };

  const [habits, tasks, diary, rules, events, workouts] = await Promise.all([
    (db as any)
      .select()
      .from(schema.habits)
      .where(and(eq(schema.habits.userId, uid), ilike(schema.habits.name, pattern)))
      .limit(5),
    (db as any)
      .select()
      .from(schema.tasks)
      .where(
        and(
          eq(schema.tasks.userId, uid),
          or(ilike(schema.tasks.title, pattern), ilike(sql`coalesce(${schema.tasks.description}, '')`, pattern))
        )
      )
      .limit(5),
    (db as any)
      .select()
      .from(schema.diaryEntries)
      .where(
        and(
          eq(schema.diaryEntries.userId, uid),
          or(ilike(schema.diaryEntries.title, pattern), ilike(schema.diaryEntries.content, pattern))
        )
      )
      .limit(5),
    (db as any)
      .select()
      .from(schema.rules)
      .where(and(eq(schema.rules.userId, uid), ilike(schema.rules.text, pattern)))
      .limit(5),
    (db as any)
      .select()
      .from(schema.events)
      .where(and(eq(schema.events.userId, uid), ilike(schema.events.title, pattern)))
      .limit(5),
    (db as any)
      .select()
      .from(schema.workouts)
      .where(and(eq(schema.workouts.userId, uid), ilike(schema.workouts.name, pattern)))
      .limit(5),
  ]);

  push(habits, "Habit", (h: any) => h.name, (h: any) => h.category, "/habits");
  push(tasks, "Task", (t: any) => t.title, (t: any) => t.dueDate ? `Due ${t.dueDate}` : t.status, "/tasks");
  push(diary, "Diary", (d: any) => d.title || "Untitled entry", (d: any) => `${d.date} · ${d.mood}`, "/diary");
  push(rules, "Rule", (r: any) => r.text, () => "Personal rule", "/rules");
  push(events, "Event", (e: any) => e.title, (e: any) => `${e.date}${e.startTime ? " " + e.startTime : ""}`, "/calendar");
  push(workouts, "Workout", (w: any) => w.name, (w: any) => `${w.date} · ${w.category}`, "/workout");

  return NextResponse.json({ items: results.slice(0, 15) });
}
