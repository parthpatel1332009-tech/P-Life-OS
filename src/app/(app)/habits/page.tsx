"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from "recharts";
import type { Habit, HabitLog } from "@/lib/db/schema";
import { api, addDays, cn, formatDate, monthName, pct, todayStr, weekRange, monthRange, parseDate } from "@/lib/client";
import { Check, EmptyState, Field, Input, Modal, PageLoader, PriorityBadge, ProgressRing, Select, Textarea, toast, useConfirm } from "@/components/ui";

const HABIT_CATEGORIES = ["Study", "Health", "Fitness", "Personal Development", "Discipline", "Productivity", "Lifestyle"];
const COLORS = ["lavender", "pink", "sage", "blue", "beige"];
const COLOR_HEX: Record<string, string> = {
  lavender: "var(--lavender-deep)",
  pink: "var(--pink-deep)",
  sage: "var(--sage-deep)",
  blue: "var(--blue-deep)",
  beige: "var(--beige-deep)",
};

const pad = (n: number) => String(n).padStart(2, "0");
const dayKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

function scheduledOn(h: Habit, day: string): boolean {
  if (!h.active || day < h.startDate) return false;
  if (h.frequency === "custom" && Array.isArray(h.days) && h.days.length > 0) {
    return h.days.includes(parseDate(day).getDay());
  }
  return true;
}

function habitStreak(h: Habit, logs: HabitLog[], today: string): number {
  const done = new Set(logs.filter((l) => l.habitId === h.id).map((l) => l.date));
  let day = today;
  if (!done.has(day)) day = dayKey(addDays(today, -1));
  let streak = 0;
  while (streak < 3650) {
    if (day < h.startDate) break; // never scheduled before the start date
    if (!scheduledOn(h, day)) {
      day = dayKey(addDays(day, -1));
      continue;
    }
    if (!done.has(day)) break;
    streak++;
    day = dayKey(addDays(day, -1));
  }
  return streak;
}

type FormState = {
  id?: string;
  name: string;
  category: string;
  target: string;
  reminderTime: string;
  startDate: string;
  frequency: string;
  days: number[];
  color: string;
};

const emptyForm = (): FormState => ({
  name: "",
  category: "Lifestyle",
  target: "",
  reminderTime: "",
  startDate: todayStr(),
  frequency: "daily",
  days: [0, 1, 2, 3, 4, 5, 6],
  color: "lavender",
});

export default function HabitsPage() {
  const [habits, setHabits] = useState<Habit[] | null>(null);
  const [logs, setLogs] = useState<HabitLog[]>([]);
  const [date, setDate] = useState(todayStr());
  const [form, setForm] = useState<FormState | null>(null);
  const [busy, setBusy] = useState(false);
  const [reportRange, setReportRange] = useState<"day" | "week" | "month" | "year">("week");
  const { confirm, node } = useConfirm();

  const today = todayStr();

  const load = useCallback(async () => {
    try {
      const [h, l] = await Promise.all([
        api<{ items: Habit[] }>("/api/r/habits"),
        api<{ items: HabitLog[] }>(`/api/r/habit-logs?from=${dayKey(addDays(todayStr(), -400))}&to=${todayStr()}`),
      ]);
      setHabits(h.items);
      setLogs(l.items);
    } catch (e: any) {
      toast(e.message || "Failed to load habits", "error");
      setHabits([]);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const logSet = useMemo(() => new Set(logs.map((l) => `${l.habitId}|${l.date}`)), [logs]);
  const activeHabits = useMemo(() => (habits || []).filter((h) => h.active), [habits]);

  const scheduledFor = useCallback(
    (day: string) => activeHabits.filter((h) => scheduledOn(h, day)),
    [activeHabits]
  );

  const doneOn = useCallback(
    (day: string) => {
      const sched = scheduledFor(day);
      return sched.filter((h) => logSet.has(`${h.id}|${day}`));
    },
    [scheduledFor, logSet]
  );

  const toggle = async (h: Habit, done: boolean) => {
    // optimistic
    setLogs((prev) => {
      const key = `${h.id}|${date}`;
      const has = prev.some((l) => l.habitId === h.id && l.date === date);
      if (done && !has) {
        return [...prev, { id: `tmp-${h.id}`, habitId: h.id, date, userId: "", completedAt: new Date() } as HabitLog];
      }
      if (!done && has) return prev.filter((l) => !(l.habitId === h.id && l.date === date));
      return prev;
    });
    try {
      await api("/api/toggle", { method: "POST", body: { kind: "habit", id: h.id, date, done } });
    } catch (e: any) {
      toast(e.message || "Could not save", "error");
      void load();
    }
  };

  const saveForm = async () => {
    if (!form) return;
    if (!form.name.trim()) {
      toast("Habit name is required", "error");
      return;
    }
    setBusy(true);
    try {
      const body = {
        ...form,
        target: form.target || null,
        reminderTime: form.reminderTime || null,
      };
      if (form.id) {
        await api(`/api/r/habits/${form.id}`, { method: "PATCH", body });
        toast("Habit updated");
      } else {
        await api("/api/r/habits", { method: "POST", body: { ...body, sortOrder: activeHabits.length } });
        toast("Habit added");
      }
      setForm(null);
      await load();
    } catch (e: any) {
      toast(e.message || "Could not save habit", "error");
    } finally {
      setBusy(false);
    }
  };

  const removeHabit = (h: Habit) => {
    confirm(`"${h.name}" and its history will be permanently deleted.`, async () => {
      try {
        await api(`/api/r/habits/${h.id}`, { method: "DELETE" });
        toast("Habit deleted");
        await load();
      } catch (e: any) {
        toast(e.message || "Could not delete", "error");
      }
    });
  };

  /* ── stats ── */
  const schedToday = scheduledFor(today);
  const doneToday = doneOn(today);
  const dailyPct = pct(doneToday.length, schedToday.length);

  const [weekStart, weekEnd] = weekRange(today);
  const [monthStart, monthEnd] = monthRange(today);

  const rangeStats = (start: string, end: string, horizon: string) => {
    let sched = 0;
    let done = 0;
    let d = start;
    while (d <= horizon && d <= end) {
      const s = scheduledFor(d);
      sched += s.length;
      done += s.filter((h) => logSet.has(`${h.id}|${d}`)).length;
      d = dayKey(addDays(d, 1));
    }
    return { pct: pct(done, sched), done, sched };
  };
  const weekly = rangeStats(weekStart, weekEnd, today);
  const monthly = rangeStats(monthStart, monthEnd, today);

  const currentStreak = useMemo(() => {
    const minStart = activeHabits.reduce((m, h) => (!m || h.startDate < m ? h.startDate : m), "");
    let streak = 0;
    let day = today;
    if (doneOn(day).length === 0 && schedToday.length > 0) day = dayKey(addDays(today, -1));
    while (streak < 3650) {
      // hard bounds: no habits yet, or walked back past every habit's start date
      if (!minStart || day < minStart) break;
      const sched = scheduledFor(day);
      if (sched.length === 0) {
        day = dayKey(addDays(day, -1));
        continue;
      }
      const done = doneOn(day).length;
      if (done / sched.length < 0.5) break;
      streak++;
      day = dayKey(addDays(day, -1));
    }
    return streak;
  }, [today, doneOn, scheduledFor, schedToday.length, activeHabits]);

  const longestStreak = useMemo(() => {
    let best = 0;
    let run = 0;
    for (let i = 400; i >= 0; i--) {
      const day = dayKey(addDays(today, -i));
      const sched = scheduledFor(day);
      if (sched.length === 0) continue;
      const rate = doneOn(day).length / sched.length;
      if (rate >= 0.5) {
        run++;
        best = Math.max(best, run);
      } else if (i !== 0) run = 0;
    }
    return Math.max(best, currentStreak);
  }, [today, scheduledFor, doneOn, currentStreak]);

  const totalCompleted = logs.length;

  /* ── consistency chart (30 days) ── */
  const consistency = useMemo(() => {
    const out: { label: string; date: string; percent: number }[] = [];
    for (let i = 29; i >= 0; i--) {
      const day = dayKey(addDays(today, -i));
      const sched = scheduledFor(day);
      const done = sched.filter((h) => logSet.has(`${h.id}|${day}`)).length;
      out.push({ label: day.slice(8), date: day, percent: sched.length ? pct(done, sched.length) : 0 });
    }
    return out;
  }, [today, scheduledFor, logSet]);

  /* ── report chart ── */
  const reportData = useMemo(() => {
    if (reportRange === "day") {
      return consistency.slice(-1).map((c) => ({ label: "Today", percent: c.percent }));
    }
    if (reportRange === "week") {
      const out: { label: string; percent: number }[] = [];
      for (let i = 0; i < 7; i++) {
        const day = dayKey(addDays(weekStart, i));
        const sched = scheduledFor(day);
        const done = sched.filter((h) => logSet.has(`${h.id}|${day}`)).length;
        out.push({ label: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"][i], percent: sched.length ? pct(done, sched.length) : 0 });
      }
      return out;
    }
    if (reportRange === "month") {
      const out: { label: string; percent: number }[] = [];
      const y = Number(today.slice(0, 4));
      const m = Number(today.slice(5, 7));
      const dim = new Date(y, m, 0).getDate();
      for (let d = 1; d <= dim; d++) {
        const day = `${today.slice(0, 7)}-${pad(d)}`;
        const sched = scheduledFor(day);
        const done = sched.filter((h) => logSet.has(`${h.id}|${day}`)).length;
        out.push({ label: String(d), percent: sched.length ? pct(done, sched.length) : 0 });
      }
      return out;
    }
    // year
    const out: { label: string; percent: number }[] = [];
    const y = Number(today.slice(0, 4));
    for (let m = 1; m <= 12; m++) {
      let sched = 0;
      let done = 0;
      const dim = new Date(y, m, 0).getDate();
      for (let d = 1; d <= dim; d++) {
        const day = `${y}-${pad(m)}-${pad(d)}`;
        if (day > today) break;
        const s = scheduledFor(day);
        sched += s.length;
        done += s.filter((h) => logSet.has(`${h.id}|${day}`)).length;
      }
      out.push({ label: monthName(m, true), percent: sched ? pct(done, sched) : 0 });
    }
    return out;
  }, [reportRange, today, scheduledFor, logSet, weekStart, consistency]);

  if (habits === null) return <PageLoader label="Loading your habits…" />;

  const schedDate = scheduledFor(date);
  const doneDate = doneOn(date);
  const remaining = schedDate.length - doneDate.length;

  return (
    <div className="space-y-5">
      {node}

      {/* header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Daily Habits</h1>
          <p className="text-[13px] text-[var(--muted)]">
            {formatDate(date, { weekday: true })} · {doneDate.length} of {schedDate.length} completed
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex items-center rounded-xl border border-[var(--line)] bg-[var(--card)]">
            <button className="px-2.5 py-2 text-[var(--muted)] hover:text-[var(--ink)]" onClick={() => setDate(dayKey(addDays(date, -1)))} aria-label="Previous day">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="m15 18-6-6 6-6" /></svg>
            </button>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value || today)}
              className="border-x border-[var(--line)] bg-transparent px-2 py-1.5 text-[13px] font-medium text-[var(--ink)] outline-none"
            />
            <button className="px-2.5 py-2 text-[var(--muted)] hover:text-[var(--ink)]" onClick={() => setDate(dayKey(addDays(date, 1)))} aria-label="Next day">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="m9 18 6-6-6-6" /></svg>
            </button>
          </div>
          {date !== today && (
            <button className="btn btn-ghost" onClick={() => setDate(today)}>Today</button>
          )}
          <button className="btn btn-primary" onClick={() => setForm(emptyForm())}>
            + New Habit
          </button>
        </div>
      </div>

      {/* stats */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-6">
        <div className="card flex items-center gap-3 p-4">
          <ProgressRing value={dailyPct} size={54} stroke={6} color="var(--lavender-deep)" />
          <div>
            <p className="text-lg font-semibold leading-none">{dailyPct}%</p>
            <p className="mt-1 text-[11px] font-medium text-[var(--muted)]">Daily completion</p>
          </div>
        </div>
        <StatCard value={`${weekly.pct}%`} label="Weekly completion" sub={`${weekly.done}/${weekly.sched}`} color="blue" />
        <StatCard value={`${monthly.pct}%`} label="Monthly completion" sub={`${monthly.done}/${monthly.sched}`} color="sage" />
        <StatCard value={String(currentStreak)} label="Current streak" sub="days ≥50%" color="pink" icon="🔥" />
        <StatCard value={String(longestStreak)} label="Longest streak" sub="days ≥50%" color="beige" icon="🏆" />
        <StatCard value={String(totalCompleted)} label="Total completed" sub="all-time check-ins" color="lavender" icon="✓" />
      </div>

      <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
        {/* checklist */}
        <div className="card p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold tracking-tight">
                {date === today ? "Today's habits" : `Habits on ${formatDate(date, { short: true })}`}
              </h2>
              <p className="text-[12px] text-[var(--muted)]">
                {remaining > 0 ? `${remaining} remaining` : schedDate.length ? "All done — great work! 🎉" : "No habits scheduled"}
              </p>
            </div>
            <div className="text-right">
              <p className="text-2xl font-semibold tracking-tight">{dailyPct}%</p>
              <p className="text-[11px] text-[var(--muted)]">{doneDate.length}/{schedDate.length}</p>
            </div>
          </div>

          {schedDate.length === 0 ? (
            <EmptyState
              title={activeHabits.length === 0 ? "No habits yet" : "Nothing scheduled"}
              hint={activeHabits.length === 0 ? "Create your first habit to start building your routine." : "All habits are paused or start on a later date."}
              action={
                <button className="btn btn-primary" onClick={() => setForm(emptyForm())}>
                  Create habit
                </button>
              }
            />
          ) : (
            <ul className="space-y-2">
              {schedDate.map((h) => {
                const done = logSet.has(`${h.id}|${date}`);
                const streak = habitStreak(h, logs, today);
                return (
                  <li
                    key={h.id}
                    className={cn(
                      "group flex items-center gap-3 rounded-xl border px-3.5 py-3 transition-all",
                      done ? "border-transparent bg-[var(--sage)]" : "border-[var(--line)] bg-[var(--card-2)] hover:border-[var(--lavender)]"
                    )}
                  >
                    <Check checked={done} onChange={(v) => void toggle(h, v)} color={COLOR_HEX[h.color] || COLOR_HEX.lavender} />
                    <div className="min-w-0 flex-1">
                      <p className={cn("truncate text-[14px] font-medium leading-tight", done && "line-through opacity-70")}>
                        {h.name}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-[var(--muted)]">
                        <span className="chip bg-[var(--lavender)] text-[var(--lavender-deep)]">{h.category}</span>
                        {h.target && <span>Target: {h.target}</span>}
                        {h.reminderTime && <span>⏰ {h.reminderTime}</span>}
                        {streak > 0 && <span className="font-semibold text-[var(--pink-deep)]">🔥 {streak}d</span>}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1 opacity-0 transition group-hover:opacity-100 focus-within:opacity-100">
                      <button
                        className="rounded-lg p-1.5 text-[var(--muted)] hover:bg-[var(--card)] hover:text-[var(--ink)]"
                        onClick={() =>
                          setForm({
                            id: h.id,
                            name: h.name,
                            category: h.category,
                            target: h.target || "",
                            reminderTime: h.reminderTime || "",
                            startDate: h.startDate,
                            frequency: h.frequency,
                            days: h.days || [0, 1, 2, 3, 4, 5, 6],
                            color: h.color,
                          })
                        }
                        aria-label={`Edit ${h.name}`}
                      >
                        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" />
                        </svg>
                      </button>
                      <button
                        className="rounded-lg p-1.5 text-[var(--muted)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]"
                        onClick={() => removeHabit(h)}
                        aria-label={`Delete ${h.name}`}
                      >
                        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
                          <path d="M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2m3 0v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" />
                        </svg>
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* consistency chart */}
        <div className="card p-5">
          <div className="mb-1 flex items-center justify-between">
            <h2 className="text-sm font-semibold tracking-tight">Consistency</h2>
            <span className="text-[11px] text-[var(--muted)]">Last 30 days</span>
          </div>
          <p className="mb-3 text-[12px] text-[var(--muted)]">Daily completion percentage</p>
          <div className="h-[210px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={consistency} margin={{ top: 5, right: 4, left: -22, bottom: 0 }}>
                <XAxis dataKey="label" tick={{ fontSize: 9, fill: "var(--muted)" }} interval={4} axisLine={false} tickLine={false} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 9, fill: "var(--muted)" }} axisLine={false} tickLine={false} width={36} />
                <Tooltip
                  cursor={{ fill: "var(--card-2)" }}
                  contentStyle={{ background: "var(--card)", border: "1px solid var(--line)", borderRadius: 10, fontSize: 12 }}
                  labelFormatter={(_, p) => (p && p.length ? formatDate(p[0].payload.date, { short: true }) : "")}
                  formatter={(v: any) => [`${v}%`, "Completed"]}
                />
                <Bar dataKey="percent" radius={[4, 4, 2, 2]}>
                  {consistency.map((c, i) => (
                    <Cell key={i} fill={c.percent === 100 ? "var(--sage-deep)" : c.percent >= 50 ? "var(--lavender-deep)" : "var(--line)"} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* reports */}
      <div className="card p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold tracking-tight">Habit reports</h2>
            <p className="text-[12px] text-[var(--muted)]">Completion by day, week, month and year</p>
          </div>
          <div className="flex rounded-xl bg-[var(--card-2)] p-1">
            {(["day", "week", "month", "year"] as const).map((r) => (
              <button
                key={r}
                onClick={() => setReportRange(r)}
                className={cn(
                  "rounded-lg px-3 py-1.5 text-[12px] font-medium capitalize transition",
                  reportRange === r ? "bg-[var(--card)] text-[var(--ink)] shadow-sm" : "text-[var(--muted)]"
                )}
              >
                {r}
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-[1fr_auto] md:items-center">
          <div className="h-[170px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={reportData} margin={{ top: 5, right: 4, left: -22, bottom: 0 }}>
                <XAxis dataKey="label" tick={{ fontSize: 10, fill: "var(--muted)" }} axisLine={false} tickLine={false} interval={reportRange === "month" ? 3 : reportRange === "year" ? 0 : 0} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 10, fill: "var(--muted)" }} axisLine={false} tickLine={false} width={36} />
                <Tooltip
                  cursor={{ fill: "var(--card-2)" }}
                  contentStyle={{ background: "var(--card)", border: "1px solid var(--line)", borderRadius: 10, fontSize: 12 }}
                  formatter={(v: any) => [`${v}%`, "Completed"]}
                />
                <Bar dataKey="percent" fill="var(--lavender-deep)" radius={[5, 5, 3, 3]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="flex gap-3 md:flex-col">
            <MiniStat label="Selected day" value={`${dailyPct}%`} sub={`${doneDate.length}/${schedDate.length} habits`} />
            <MiniStat label="This week" value={`${weekly.pct}%`} sub={`${weekly.done}/${weekly.sched} check-ins`} />
            <MiniStat label="This month" value={`${monthly.pct}%`} sub={`${monthly.done}/${monthly.sched} check-ins`} />
          </div>
        </div>
      </div>

      {/* history note */}
      <div className="card flex flex-wrap items-center justify-between gap-3 bg-[var(--card-2)] p-4">
        <div>
          <p className="text-[13px] font-semibold">Habit history</p>
          <p className="text-[12px] text-[var(--muted)]">
            Use the date picker above to view or correct any past day — missed habits show unchecked, completed ones stay ticked.
          </p>
        </div>
        <div className="flex gap-2">
          <button className="btn btn-ghost" onClick={() => setDate(dayKey(addDays(today, -1)))}>Yesterday</button>
          <button className="btn btn-ghost" onClick={() => setDate(today)}>Back to today</button>
        </div>
      </div>

      {/* create/edit modal */}
      <Modal open={!!form} onClose={() => setForm(null)} title={form?.id ? "Edit habit" : "New habit"}>
        {form && (
          <div className="space-y-4">
            <Field label="Habit name">
              <Input
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. Wake up early"
                autoFocus
              />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Category">
                <Select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                  {HABIT_CATEGORIES.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </Select>
              </Field>
              <Field label="Target (optional)">
                <Input value={form.target} onChange={(e) => setForm({ ...form, target: e.target.value })} placeholder="e.g. 30 min, 8 glasses" />
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Reminder time">
                <Input type="time" value={form.reminderTime} onChange={(e) => setForm({ ...form, reminderTime: e.target.value })} />
              </Field>
              <Field label="Start date">
                <Input type="date" value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} />
              </Field>
            </div>
            <Field label="Frequency">
              <div className="flex gap-2">
                {["daily", "custom"].map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setForm({ ...form, frequency: f })}
                    className={cn("btn flex-1", form.frequency === f ? "btn-soft" : "btn-ghost")}
                  >
                    {f === "daily" ? "Every day" : "Custom days"}
                  </button>
                ))}
              </div>
            </Field>
            {form.frequency === "custom" && (
              <Field label="Active days">
                <div className="flex gap-1.5">
                  {["S", "M", "T", "W", "T", "F", "S"].map((d, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() =>
                        setForm({
                          ...form,
                          days: form.days.includes(i) ? form.days.filter((x) => x !== i) : [...form.days, i],
                        })
                      }
                      className={cn(
                        "h-9 w-9 rounded-lg border text-xs font-semibold transition",
                        form.days.includes(i)
                          ? "border-[var(--lavender-deep)] bg-[var(--lavender)] text-[var(--lavender-deep)]"
                          : "border-[var(--line)] text-[var(--muted)]"
                      )}
                    >
                      {d}
                    </button>
                  ))}
                </div>
              </Field>
            )}
            <Field label="Color">
              <div className="flex gap-2">
                {COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setForm({ ...form, color: c })}
                    className="h-8 w-8 rounded-full border-2 transition"
                    style={{ background: `var(--${c})`, borderColor: form.color === c ? `var(--${c}-deep)` : "transparent" }}
                    aria-label={c}
                  />
                ))}
              </div>
            </Field>
            <div className="flex justify-end gap-2 pt-1">
              <button className="btn btn-ghost" onClick={() => setForm(null)}>Cancel</button>
              <button className="btn btn-primary" onClick={() => void saveForm()} disabled={busy}>
                {busy ? "Saving…" : form.id ? "Save changes" : "Add habit"}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

function StatCard({
  value,
  label,
  sub,
  color,
  icon,
}: {
  value: string;
  label: string;
  sub?: string;
  color: string;
  icon?: string;
}) {
  return (
    <div className="card p-4">
      <div className="flex items-center gap-2">
        <span
          className="flex h-7 w-7 items-center justify-center rounded-lg text-sm font-bold"
          style={{ background: `var(--${color})`, color: `var(--${color}-deep)` }}
        >
          {icon ?? value}
        </span>
        <div className="min-w-0">
          <p className="truncate text-lg font-semibold leading-none">{value}</p>
          <p className="mt-1 truncate text-[11px] font-medium text-[var(--muted)]">{label}</p>
        </div>
      </div>
      {sub && <p className="mt-2 text-[11px] text-[var(--muted)]">{sub}</p>}
    </div>
  );
}

function MiniStat({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="rounded-xl bg-[var(--card-2)] px-4 py-3">
      <p className="text-[11px] font-medium text-[var(--muted)]">{label}</p>
      <p className="text-lg font-semibold leading-tight">{value}</p>
      <p className="text-[11px] text-[var(--muted)]">{sub}</p>
    </div>
  );
}
