"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Legend,
} from "recharts";
import { api, cn, formatDate, formatINR, relDay, todayStr } from "@/lib/client";
import { quoteOfTheDay } from "@/lib/quotes";
import { PageLoader, PriorityBadge, ProgressRing, ProgressBar, toast } from "@/components/ui";

type Dashboard = {
  today: string;
  habits: { total: number; done: number; percent: number; allTimeCompleted: number; currentStreak: number; longestStreak: number };
  tasks: { pendingToday: number; overdue: number; completedTotal: number; completedToday: number; total: number };
  upcoming: Array<{ id: string; title: string; dueDate: string; priority: string }>;
  productivity: {
    weekly: { percent: number; completed: number; total: number; tasksCompleted: number; tasksTotal: number; habitsCompleted: number; habitsTotal: number };
    monthly: { percent: number; completed: number; total: number; tasksCompleted: number; tasksTotal: number; habitsCompleted: number; habitsTotal: number };
  };
  workout: { weekDone: number; weekTotal: number; yogaDone: number; streak: number; totalDays: number; percent: number };
  money: { spent: number; income: number; budget: number; remaining: number; byCategory: Record<string, number>; savings: number; savingsTarget: number };
  rules: { total: number; followedToday: number };
  consistency: Array<{ date: string; percent: number }>;
  events: Array<{ id: string; title: string; date: string; startTime: string | null; type: string; color: string }>;
  notifications: Array<{ type: string; title: string }>;
};

const PIE_COLORS = ["var(--lavender-deep)", "var(--sage-deep)", "var(--blue-deep)", "var(--pink-deep)", "var(--beige-deep)", "var(--amber)", "var(--danger)", "#8f8f99", "#5f9ea0"];

export default function DashboardPage() {
  const [data, setData] = useState<Dashboard | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const d = await api<Dashboard>(`/api/dashboard?today=${todayStr()}`);
      setData(d);
    } catch (e: any) {
      if (e.status !== 401) setError(e.message || "Failed to load dashboard");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (error) {
    return (
      <div className="card p-8 text-center">
        <p className="text-sm font-medium text-[var(--danger)]">{error}</p>
        <button className="btn btn-ghost mt-4" onClick={() => void load()}>Retry</button>
      </div>
    );
  }
  if (!data) return <PageLoader label="Preparing your dashboard…" />;

  const quote = quoteOfTheDay();
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const pieData = Object.entries(data.money.byCategory)
    .map(([name, value]) => ({ name, value: Math.round(value) }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 6);

  const weekLabels = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

  return (
    <div className="space-y-5">
      {/* greeting + quote */}
      <div className="grid gap-4 lg:grid-cols-[1.5fr_1fr]">
        <div className="card flex flex-col justify-between gap-4 p-5 sm:p-6">
          <div>
            <p className="text-[12px] font-semibold uppercase tracking-wider text-[var(--muted)]">
              {formatDate(data.today, { weekday: true })}
            </p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight">{greeting}, {data.habits.total >= 0 ? "Champion" : ""} 👋</h1>
            <p className="mt-1 text-sm text-[var(--muted)]">
              {data.habits.done === data.habits.total && data.habits.total > 0
                ? "All habits complete today — outstanding!"
                : `${data.habits.total - data.habits.done} habits and ${data.tasks.pendingToday} tasks are waiting for you.`}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href="/habits" className="btn btn-primary">Open habits</Link>
            <Link href="/tasks" className="btn btn-ghost">View tasks</Link>
            <Link href="/calendar" className="btn btn-ghost">Calendar</Link>
          </div>
        </div>
        <div className="card flex flex-col justify-center p-5 sm:p-6">
          <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-[var(--lavender-deep)]">Daily motivation</p>
          <p className="text-sm font-medium leading-relaxed italic">“{quote.text}”</p>
          <p className="mt-2 text-xs text-[var(--muted)]">— {quote.author}</p>
        </div>
      </div>

      {/* stat cards */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <div className="card flex items-center gap-3 p-4">
          <ProgressRing value={data.habits.percent} size={56} stroke={6} color="var(--lavender-deep)" />
          <div className="min-w-0">
            <p className="truncate text-[13px] font-semibold">{data.habits.done}/{data.habits.total} habits</p>
            <p className="mt-0.5 text-[11px] text-[var(--muted)]">🔥 {data.habits.currentStreak}-day streak</p>
          </div>
        </div>
        <div className="card p-4">
          <div className="flex items-center justify-between">
            <p className="text-[12px] font-medium text-[var(--muted)]">Tasks</p>
            <span className="chip bg-[var(--blue)] text-[var(--blue-deep)]">{data.tasks.completedToday} done today</span>
          </div>
          <p className="mt-2 text-2xl font-semibold tracking-tight">
            {data.tasks.pendingToday}
            <span className="text-sm font-normal text-[var(--muted)]"> pending</span>
          </p>
          <p className="mt-1 text-[11px] text-[var(--muted)]">
            {data.tasks.completedTotal}/{data.tasks.total} completed overall
            {data.tasks.overdue > 0 && (
              <span className="ml-1 font-semibold text-[var(--danger)]">· {data.tasks.overdue} overdue</span>
            )}
          </p>
        </div>
        <div className="card p-4">
          <p className="text-[12px] font-medium text-[var(--muted)]">Workout this week</p>
          <div className="mt-2 flex items-end gap-2">
            <p className="text-2xl font-semibold tracking-tight">{data.workout.weekDone}<span className="text-sm font-normal text-[var(--muted)]">/{data.workout.weekTotal || 0}</span></p>
            <span className="mb-1 text-[11px] text-[var(--muted)]">{data.workout.yogaDone} yoga</span>
          </div>
          <div className="mt-2">
            <ProgressBar value={data.workout.percent} color="sage" height={6} />
          </div>
          <p className="mt-1.5 text-[11px] text-[var(--muted)]">🔥 {data.workout.streak}-day workout streak</p>
        </div>
        <div className="card p-4">
          <p className="text-[12px] font-medium text-[var(--muted)]">Spent this month</p>
          <p className="mt-2 text-2xl font-semibold tracking-tight">{formatINR(data.money.spent)}</p>
          <p className="mt-1 text-[11px] text-[var(--muted)]">
            of {data.money.budget > 0 ? `${formatINR(data.money.budget)} budget` : "no budget set"}
            {data.money.budget > 0 && (
              <span className={cn("ml-1 font-semibold", data.money.remaining < 0 ? "text-[var(--danger)]" : "text-[var(--sage-deep)]")}>
                {formatINR(Math.abs(data.money.remaining))} {data.money.remaining < 0 ? "over" : "left"}
              </span>
            )}
          </p>
          <div className="mt-2">
            <ProgressBar
              value={data.money.budget > 0 ? Math.min(100, (data.money.spent / data.money.budget) * 100) : 0}
              color={data.money.budget > 0 && data.money.spent > data.money.budget ? "pink" : "beige"}
              height={6}
            />
          </div>
        </div>
      </div>

      {/* productivity */}
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="card p-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold tracking-tight">Weekly productivity</h2>
              <p className="text-[11px] text-[var(--muted)]">tasks + habits completed this week</p>
            </div>
            <span className="text-xl font-semibold">{data.productivity.weekly.percent}%</span>
          </div>
          <div className="mt-3">
            <ProgressBar value={data.productivity.weekly.percent} color="lavender" />
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2 text-[11px] text-[var(--muted)]">
            <span>Tasks: <b className="text-[var(--ink)]">{data.productivity.weekly.tasksCompleted}/{data.productivity.weekly.tasksTotal}</b></span>
            <span>Habits: <b className="text-[var(--ink)]">{data.productivity.weekly.habitsCompleted}/{data.productivity.weekly.habitsTotal}</b></span>
          </div>
        </div>
        <div className="card p-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold tracking-tight">Monthly productivity</h2>
              <p className="text-[11px] text-[var(--muted)]">so far this month</p>
            </div>
            <span className="text-xl font-semibold">{data.productivity.monthly.percent}%</span>
          </div>
          <div className="mt-3">
            <ProgressBar value={data.productivity.monthly.percent} color="sage" />
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2 text-[11px] text-[var(--muted)]">
            <span>Tasks: <b className="text-[var(--ink)]">{data.productivity.monthly.tasksCompleted}/{data.productivity.monthly.tasksTotal}</b></span>
            <span>Habits: <b className="text-[var(--ink)]">{data.productivity.monthly.habitsCompleted}/{data.productivity.monthly.habitsTotal}</b></span>
          </div>
        </div>
        <div className="card p-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold tracking-tight">Personal rules</h2>
              <p className="text-[11px] text-[var(--muted)]">followed today</p>
            </div>
            <span className="text-xl font-semibold">{data.rules.followedToday}/{data.rules.total}</span>
          </div>
          <div className="mt-3">
            <ProgressBar value={data.rules.total ? (data.rules.followedToday / data.rules.total) * 100 : 0} color="pink" />
          </div>
          <Link href="/rules" className="mt-3 inline-block text-[11px] font-semibold text-[var(--lavender-deep)] hover:underline">
            Review my rules →
          </Link>
        </div>
      </div>

      {/* charts + lists */}
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="card p-5 lg:col-span-2">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold tracking-tight">Habit consistency</h2>
              <p className="text-[11px] text-[var(--muted)]">Last 30 days</p>
            </div>
            <Link href="/habits" className="text-[11px] font-semibold text-[var(--lavender-deep)] hover:underline">Details →</Link>
          </div>
          <div className="h-[180px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.consistency} margin={{ top: 4, right: 4, left: -24, bottom: 0 }}>
                <XAxis dataKey="date" tick={{ fontSize: 9, fill: "var(--muted)" }} tickFormatter={(v: string) => v.slice(8)} interval={4} axisLine={false} tickLine={false} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 9, fill: "var(--muted)" }} axisLine={false} tickLine={false} width={36} />
                <Tooltip
                  cursor={{ fill: "var(--card-2)" }}
                  contentStyle={{ background: "var(--card)", border: "1px solid var(--line)", borderRadius: 10, fontSize: 12 }}
                  labelFormatter={(v: any) => formatDate(String(v), { short: true })}
                  formatter={(v: any) => [`${v}%`, "Completed"]}
                />
                <Bar dataKey="percent" fill="var(--lavender-deep)" radius={[3, 3, 2, 2]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold tracking-tight">Upcoming deadlines</h2>
            <Link href="/tasks" className="text-[11px] font-semibold text-[var(--lavender-deep)] hover:underline">All →</Link>
          </div>
          {data.upcoming.length === 0 ? (
            <p className="py-6 text-center text-xs text-[var(--muted)]">No deadlines in the next 14 days 🎉</p>
          ) : (
            <ul className="space-y-2">
              {data.upcoming.map((t) => (
                <li key={t.id} className="flex items-center justify-between gap-2 rounded-xl bg-[var(--card-2)] px-3 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-medium">{t.title}</p>
                    <p className="text-[11px] text-[var(--muted)]">{relDay(t.dueDate)}</p>
                  </div>
                  <PriorityBadge priority={t.priority} />
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* money + events */}
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="card p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold tracking-tight">Spending by category</h2>
            <Link href="/money" className="text-[11px] font-semibold text-[var(--lavender-deep)] hover:underline">Money →</Link>
          </div>
          {pieData.length === 0 ? (
            <p className="py-10 text-center text-xs text-[var(--muted)]">No expenses recorded this month</p>
          ) : (
            <div className="h-[180px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={pieData} dataKey="value" nameKey="name" innerRadius={44} outerRadius={68} paddingAngle={3} stroke="none">
                    {pieData.map((_, i) => (
                      <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Legend verticalAlign="bottom" height={24} formatter={(v: string) => <span style={{ fontSize: 10, color: "var(--muted)" }}>{v}</span>} />
                  <Tooltip
                    contentStyle={{ background: "var(--card)", border: "1px solid var(--line)", borderRadius: 10, fontSize: 12 }}
                    formatter={(v: any) => formatINR(v)}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="card p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold tracking-tight">Coming up</h2>
            <Link href="/calendar" className="text-[11px] font-semibold text-[var(--lavender-deep)] hover:underline">Calendar →</Link>
          </div>
          {data.events.length === 0 ? (
            <p className="py-6 text-center text-xs text-[var(--muted)]">No events in the next 30 days</p>
          ) : (
            <ul className="space-y-2">
              {data.events.map((e) => (
                <li key={e.id} className="flex items-center gap-2.5 rounded-xl bg-[var(--card-2)] px-3 py-2.5">
                  <span className="h-8 w-1 rounded-full" style={{ background: `var(--${e.color}-deep)` }} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-medium">{e.title}</p>
                    <p className="text-[11px] text-[var(--muted)]">
                      {relDay(e.date)}{e.startTime ? ` · ${e.startTime}` : ""}
                    </p>
                  </div>
                  <span className="chip bg-[var(--card)] text-[var(--muted)]">{e.type}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="card p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold tracking-tight">Savings goals</h2>
            <Link href="/money" className="text-[11px] font-semibold text-[var(--lavender-deep)] hover:underline">Manage →</Link>
          </div>
          <div className="flex flex-col items-center py-3">
            <ProgressRing
              value={data.money.savingsTarget > 0 ? Math.min(100, (data.money.savings / data.money.savingsTarget) * 100) : 0}
              size={92}
              stroke={9}
              color="var(--sage-deep)"
              sub="saved"
            />
            <p className="mt-3 text-lg font-semibold">{formatINR(data.money.savings)}</p>
            <p className="text-[11px] text-[var(--muted)]">
              of {formatINR(data.money.savingsTarget)} target
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
