import { NextResponse } from "next/server";
import { and, eq, gte, lte } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { requireUser, isResponse } from "@/lib/api";

export const dynamic = "force-dynamic";

const pad = (n: number) => String(n).padStart(2, "0");
const fmt = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = (s: string) => new Date(`${s}T00:00:00`);
const addDays = (d: Date, n: number) => new Date(d.getTime() + n * 86400000);

function weekRange(today: string): [string, string] {
  const d = parse(today);
  const dow = (d.getDay() + 6) % 7; // 0 = Monday
  const start = addDays(d, -dow);
  const end = addDays(start, 6);
  return [fmt(start), fmt(end)];
}

function monthRange(today: string): [string, string] {
  const y = Number(today.slice(0, 4));
  const m = Number(today.slice(5, 7));
  return [`${today.slice(0, 7)}-01`, `${today.slice(0, 7)}-31`];
}

function scheduledOn(habit: { startDate: string; frequency: string; days: number[] | null }, day: string): boolean {
  if (day < habit.startDate) return false;
  if (habit.frequency === "custom" && Array.isArray(habit.days) && habit.days.length > 0) {
    return habit.days.includes(parse(day).getDay());
  }
  return true;
}

export async function GET(req: Request) {
  const user = await requireUser();
  if (isResponse(user)) return user;
  const url = new URL(req.url);
  const today = url.searchParams.get("today") || fmt(new Date());
  const db = await getDb();
  const uid = user.id;

  const [weekStart, weekEnd] = weekRange(today);
  const [monthStart, monthEnd] = monthRange(today);
  const yearStart = `${today.slice(0, 4)}-01-01`;
  const rangeStart = fmt(addDays(parse(today), -400));

  const [habits, habitLogs, tasks, workouts, yoga, events, expenses, incomes, budgets, goals, rules, ruleLogs] =
    await Promise.all([
      (db as any).select().from(schema.habits).where(and(eq(schema.habits.userId, uid), eq(schema.habits.active, true))),
      (db as any)
        .select()
        .from(schema.habitLogs)
        .where(and(eq(schema.habitLogs.userId, uid), gte(schema.habitLogs.date, rangeStart), lte(schema.habitLogs.date, today))),
      (db as any).select().from(schema.tasks).where(eq(schema.tasks.userId, uid)),
      (db as any)
        .select()
        .from(schema.workouts)
        .where(and(eq(schema.workouts.userId, uid), gte(schema.workouts.date, weekStart))),
      (db as any)
        .select()
        .from(schema.yogaLogs)
        .where(and(eq(schema.yogaLogs.userId, uid), gte(schema.yogaLogs.date, weekStart))),
      (db as any)
        .select()
        .from(schema.events)
        .where(and(eq(schema.events.userId, uid), gte(schema.events.date, today), lte(schema.events.date, fmt(addDays(parse(today), 30))))),
      (db as any)
        .select()
        .from(schema.expenses)
        .where(and(eq(schema.expenses.userId, uid), gte(schema.expenses.date, monthStart), lte(schema.expenses.date, monthEnd))),
      (db as any)
        .select()
        .from(schema.incomes)
        .where(and(eq(schema.incomes.userId, uid), gte(schema.incomes.date, monthStart), lte(schema.incomes.date, monthEnd))),
      (db as any)
        .select()
        .from(schema.budgets)
        .where(and(eq(schema.budgets.userId, uid), eq(schema.budgets.month, today.slice(0, 7)))),
      (db as any).select().from(schema.savingsGoals).where(eq(schema.savingsGoals.userId, uid)),
      (db as any).select().from(schema.rules).where(and(eq(schema.rules.userId, uid), eq(schema.rules.active, true))),
      (db as any)
        .select()
        .from(schema.ruleLogs)
        .where(and(eq(schema.ruleLogs.userId, uid), gte(schema.ruleLogs.date, weekStart))),
    ]);

  /* ── habits today ── */
  const scheduledToday = habits.filter((h: any) => scheduledOn(h, today));
  const doneTodayIds = new Set(
    habitLogs.filter((l: any) => l.date === today).map((l: any) => l.habitId)
  );
  const habitsDoneToday = scheduledToday.filter((h: any) => doneTodayIds.has(h.id)).length;
  const habitDailyPct = scheduledToday.length ? Math.round((habitsDoneToday / scheduledToday.length) * 100) : 0;

  /* ── productivity (tasks + habits) for a date range ── */
  const productivity = (start: string, end: string, upTo?: string) => {
    const horizon = upTo && upTo < end ? upTo : end;
    const dueTasks = tasks.filter((t: any) => t.dueDate && t.dueDate >= start && t.dueDate <= horizon);
    const doneTasks = dueTasks.filter((t: any) => t.status === "completed");
    let schedCount = 0;
    let doneLogs = 0;
    const logSet = new Set(habitLogs.filter((l: any) => l.date >= start && l.date <= horizon).map((l: any) => `${l.habitId}|${l.date}`));
    const dayCount = Math.max(1, Math.round((parse(horizon).getTime() - parse(start).getTime()) / 86400000) + 1);
    for (const h of habits) {
      for (let i = 0; i < dayCount; i++) {
        const day = fmt(addDays(parse(start), i));
        if (day > horizon) break;
        if (scheduledOn(h, day)) {
          schedCount++;
          if (logSet.has(`${h.id}|${day}`)) doneLogs++;
        }
      }
    }
    const taskPart = dueTasks.length;
    const total = taskPart + schedCount;
    const completed = doneTasks.length + doneLogs;
    return {
      percent: total ? Math.round((completed / total) * 100) : 0,
      completed,
      total,
      tasksCompleted: doneTasks.length,
      tasksTotal: dueTasks.length,
      habitsCompleted: doneLogs,
      habitsTotal: schedCount,
    };
  };

  const weekly = productivity(weekStart, weekEnd, today);
  const monthly = productivity(monthStart, monthEnd, today);

  /* ── tasks overview ── */
  const isOverdue = (t: any) => t.status !== "completed" && t.dueDate && t.dueDate < today;
  const overdue = tasks.filter(isOverdue);
  const pendingToday = tasks.filter(
    (t: any) => t.status !== "completed" && t.dueDate && t.dueDate <= today
  );
  const completedTotal = tasks.filter((t: any) => t.status === "completed").length;
  const completedToday = tasks.filter(
    (t: any) => t.status === "completed" && t.completedAt && fmt(new Date(t.completedAt)) === today
  ).length;

  const upcoming = tasks
    .filter((t: any) => t.status !== "completed" && t.dueDate && t.dueDate >= today && t.dueDate <= fmt(addDays(parse(today), 14)))
    .sort((a: any, b: any) => (a.dueDate < b.dueDate ? -1 : a.dueDate > b.dueDate ? 1 : 0))
    .slice(0, 6)
    .map((t: any) => ({ id: t.id, title: t.title, dueDate: t.dueDate, priority: t.priority }));

  /* ── habit streaks (day counts where ≥50 % of scheduled habits done) ── */
  const logsByDay = new Map<string, Set<string>>();
  for (const l of habitLogs) {
    if (!logsByDay.has(l.date)) logsByDay.set(l.date, new Set());
    logsByDay.get(l.date)!.add(l.habitId);
  }
  const minStart = habits.reduce(
    (m: string, h: any) => (!m || h.startDate < m ? h.startDate : m),
    ""
  );
  const dayRate = (day: string): number | null => {
    const sched = habits.filter((h: any) => scheduledOn(h, day));
    if (sched.length === 0) return null; // no obligations → neutral day
    const done = logsByDay.get(day);
    if (!done) return 0;
    return sched.filter((h: any) => done.has(h.id)).length / sched.length;
  };
  let currentStreak = 0;
  {
    let day = today;
    let rate = dayRate(day);
    if (rate !== null && rate < 0.5) {
      day = fmt(addDays(parse(today), -1)); // allow today to still be in progress
      rate = dayRate(day);
    }
    while (rate !== null && rate >= 0.5) {
      currentStreak++;
      day = fmt(addDays(parse(day), -1));
      if (minStart && day < minStart) break;
      rate = dayRate(day);
      if (currentStreak > 3650) break;
    }
  }
  let longestStreak = 0;
  {
    let run = 0;
    for (let i = 400; i >= 0; i--) {
      const day = fmt(addDays(parse(today), -i));
      if ((dayRate(day) ?? -1) >= 0.5) {
        run++;
        longestStreak = Math.max(longestStreak, run);
      } else if (i !== 0) {
        run = 0;
      }
    }
    longestStreak = Math.max(longestStreak, currentStreak);
  }

  const totalCompletedLogs = habitLogs.length;

  /* ── consistency: last 30 days daily % ── */
  const consistency: { date: string; percent: number }[] = [];
  for (let i = 29; i >= 0; i--) {
    const day = fmt(addDays(parse(today), -i));
    const sched = habits.filter((h: any) => scheduledOn(h, day));
    const done = logsByDay.get(day);
    const completed = done ? sched.filter((h: any) => done.has(h.id)).length : 0;
    consistency.push({ date: day, percent: sched.length ? Math.round((completed / sched.length) * 100) : 0 });
  }

  /* ── workout ── */
  const workoutsDone = workouts.filter((w: any) => w.done).length;
  const workoutDays = new Set(workouts.filter((w: any) => w.done).map((w: any) => w.date));
  const yogaDone = yoga.filter((y: any) => y.done).length;
  let workoutStreak = 0;
  {
    let day = today;
    if (!workoutDays.has(day)) day = fmt(addDays(parse(today), -1));
    while (workoutDays.has(day)) {
      workoutStreak++;
      day = fmt(addDays(parse(day), -1));
    }
  }

  /* ── money ── */
  const spentThisMonth = expenses.reduce((s: number, e: any) => s + Number(e.amount || 0), 0);
  const incomeThisMonth = incomes.reduce((s: number, i: any) => s + Number(i.amount || 0), 0);
  const overallBudget = budgets.find((b: any) => b.category === "");
  const budgetAmount = overallBudget ? Number(overallBudget.amount) : 0;
  const expenseByCategory: Record<string, number> = {};
  for (const e of expenses) expenseByCategory[e.category] = (expenseByCategory[e.category] || 0) + Number(e.amount || 0);
  const savingsTotal = goals.reduce((s: number, g: any) => s + Number(g.savedAmount || 0), 0);
  const savingsTarget = goals.reduce((s: number, g: any) => s + Number(g.targetAmount || 0), 0);

  /* ── rules today ── */
  const ruleLogIds = new Set(ruleLogs.filter((l: any) => l.date === today).map((l: any) => l.ruleId));
  const rulesFollowedToday = rules.filter((r: any) => ruleLogIds.has(r.id)).length;

  /* ── notifications ── */
  const todayEvents = events.filter((e: any) => e.date === today);
  const notifications = [
    ...overdue.slice(0, 3).map((t: any) => ({ type: "overdue", title: `Overdue: ${t.title}` })),
    ...(habitsDoneToday < scheduledToday.length
      ? [{ type: "habits", title: `${scheduledToday.length - habitsDoneToday} habits left today` }]
      : []),
    ...todayEvents.map((e: any) => ({ type: "event", title: e.title })),
  ];

  return NextResponse.json({
    today,
    habits: {
      total: scheduledToday.length,
      done: habitsDoneToday,
      percent: habitDailyPct,
      allTimeCompleted: totalCompletedLogs,
      currentStreak,
      longestStreak,
    },
    tasks: {
      pendingToday: pendingToday.length,
      overdue: overdue.length,
      completedTotal,
      completedToday,
      total: tasks.length,
    },
    upcoming,
    productivity: { weekly, monthly },
    workout: {
      weekDone: workoutsDone,
      weekTotal: workouts.length,
      yogaDone,
      streak: workoutStreak,
      totalDays: workoutDays.size,
      percent: workouts.length ? Math.round((workoutsDone / workouts.length) * 100) : 0,
    },
    money: {
      spent: Math.round(spentThisMonth * 100) / 100,
      income: Math.round(incomeThisMonth * 100) / 100,
      budget: budgetAmount,
      remaining: Math.round((budgetAmount - spentThisMonth) * 100) / 100,
      byCategory: expenseByCategory,
      savings: Math.round(savingsTotal * 100) / 100,
      savingsTarget: Math.round(savingsTarget * 100) / 100,
    },
    rules: { total: rules.length, followedToday: rulesFollowedToday },
    consistency,
    events: events.slice(0, 8).map((e: any) => ({ id: e.id, title: e.title, date: e.date, startTime: e.startTime, type: e.type, color: e.color })),
    notifications,
    yearStart,
  });
}
