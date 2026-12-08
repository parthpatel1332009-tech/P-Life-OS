"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from "recharts";
import type { Workout, YogaLog } from "@/lib/db/schema";
import { api, addDays, cn, formatDate, monthRange, todayStr, weekRange, relDay } from "@/lib/client";
import { Check, EmptyState, Field, Input, Modal, PageLoader, ProgressBar, Select, Textarea, toast, useConfirm } from "@/components/ui";

const WORKOUT_CATEGORIES = ["Chest", "Back", "Shoulders", "Arms", "Legs", "Abs", "Full Body", "Cardio"];
const YOGA_TYPES = ["Morning Yoga", "Evening Yoga", "Meditation", "Breathing", "Stretching", "Flexibility"];

const pad = (n: number) => String(n).padStart(2, "0");
const key = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

type Tab = "workout" | "yoga" | "stats";
type WForm = { id?: string; date: string; name: string; category: string; sets: string; reps: string; weight: string; duration: string; notes: string };
type YForm = { id?: string; date: string; type: string; duration: string; notes: string };

const emptyW = (date: string): WForm => ({ date, name: "", category: "Full Body", sets: "", reps: "", weight: "", duration: "", notes: "" });
const emptyY = (date: string): YForm => ({ date, type: "Morning Yoga", duration: "", notes: "" });

export default function WorkoutPage() {
  const [tab, setTab] = useState<Tab>("workout");
  const [workouts, setWorkouts] = useState<Workout[] | null>(null);
  const [yoga, setYoga] = useState<YogaLog[]>([]);
  const [date, setDate] = useState(todayStr());
  const [wForm, setWForm] = useState<WForm | null>(null);
  const [yForm, setYForm] = useState<YForm | null>(null);
  const [busy, setBusy] = useState(false);
  const { confirm, node } = useConfirm();
  const today = todayStr();

  const load = useCallback(async () => {
    try {
      const [w, y] = await Promise.all([
        api<{ items: Workout[] }>(`/api/r/workouts?from=${key(addDays(todayStr(), -120))}&to=${key(addDays(todayStr(), 60))}`),
        api<{ items: YogaLog[] }>(`/api/r/yoga?from=${key(addDays(todayStr(), -120))}&to=${key(addDays(todayStr(), 60))}`),
      ]);
      setWorkouts(w.items);
      setYoga(y.items);
    } catch (e: any) {
      toast(e.message || "Failed to load", "error");
      setWorkouts([]);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    if (p.get("new") === "1") setWForm(emptyW(todayStr()));
  }, []);

  const toggleW = async (w: Workout) => {
    setWorkouts((list) => (list || []).map((x) => (x.id === w.id ? { ...x, done: !w.done } : x)));
    try {
      await api("/api/toggle", { method: "POST", body: { kind: "workout", id: w.id, done: !w.done } });
    } catch (e: any) {
      toast(e.message || "Could not save", "error");
      void load();
    }
  };

  const toggleY = async (y: YogaLog) => {
    setYoga((list) => list.map((x) => (x.id === y.id ? { ...x, done: !y.done } : x)));
    try {
      await api("/api/toggle", { method: "POST", body: { kind: "yoga", id: y.id, done: !y.done } });
    } catch (e: any) {
      toast(e.message || "Could not save", "error");
      void load();
    }
  };

  const saveW = async () => {
    if (!wForm || !wForm.name.trim()) return toast("Exercise name is required", "error");
    setBusy(true);
    try {
      const body = {
        ...wForm,
        sets: wForm.sets ? Number(wForm.sets) : null,
        reps: wForm.reps ? Number(wForm.reps) : null,
        weight: wForm.weight ? Number(wForm.weight) : null,
        duration: wForm.duration ? Number(wForm.duration) : null,
        notes: wForm.notes || null,
      };
      if (wForm.id) {
        await api(`/api/r/workouts/${wForm.id}`, { method: "PATCH", body });
        toast("Workout updated");
      } else {
        await api("/api/r/workouts", { method: "POST", body });
        toast("Workout added");
      }
      setWForm(null);
      await load();
    } catch (e: any) {
      toast(e.message || "Could not save", "error");
    } finally {
      setBusy(false);
    }
  };

  const saveY = async () => {
    if (!yForm) return;
    setBusy(true);
    try {
      const body = { ...yForm, duration: yForm.duration ? Number(yForm.duration) : null, notes: yForm.notes || null };
      if (yForm.id) {
        await api(`/api/r/yoga/${yForm.id}`, { method: "PATCH", body });
        toast("Session updated");
      } else {
        await api("/api/r/yoga", { method: "POST", body });
        toast("Session added");
      }
      setYForm(null);
      await load();
    } catch (e: any) {
      toast(e.message || "Could not save", "error");
    } finally {
      setBusy(false);
    }
  };

  const removeW = (w: Workout) =>
    confirm(`Delete "${w.name}"?`, async () => {
      try {
        await api(`/api/r/workouts/${w.id}`, { method: "DELETE" });
        toast("Deleted");
        await load();
      } catch (e: any) {
        toast(e.message || "Could not delete", "error");
      }
    });

  const removeY = (y: YogaLog) =>
    confirm(`Delete this ${y.type} session?`, async () => {
      try {
        await api(`/api/r/yoga/${y.id}`, { method: "DELETE" });
        toast("Deleted");
        await load();
      } catch (e: any) {
        toast(e.message || "Could not delete", "error");
      }
    });

  /* ── stats ── */
  const stats = useMemo(() => {
    if (!workouts) return null;
    const [ws, we] = weekRange(today);
    const [ms, me] = monthRange(today);
    const doneDays = new Set(workouts.filter((w) => w.done).map((w) => w.date));
    const weekList = workouts.filter((w) => w.date >= ws && w.date <= we);
    const monthList = workouts.filter((w) => w.date >= ms && w.date <= me);
    let streak = 0;
    let day = today;
    if (!doneDays.has(day)) day = key(addDays(today, -1));
    while (doneDays.has(day) && streak < 365) {
      streak++;
      day = key(addDays(day, -1));
    }
    // last 8 weeks volume
    const weeks = Array.from({ length: 8 }, (_, i) => {
      const end = key(addDays(today, -(7 - i * 7)));
      const start = key(addDays(end, -6));
      const list = workouts.filter((w) => w.done && w.date >= start && w.date <= end);
      return { label: `W${i + 1}`, count: list.length };
    });
    return {
      weekDone: weekList.filter((w) => w.done).length,
      weekTotal: weekList.length,
      monthDone: monthList.filter((w) => w.done).length,
      monthTotal: monthList.length,
      totalDays: doneDays.size,
      streak,
      yogaWeek: yoga.filter((y) => y.done && y.date >= ws && y.date <= we).length,
      yogaMonth: yoga.filter((y) => y.done && y.date >= ms && y.date <= me).length,
      totalMinutes: workouts.filter((w) => w.done).reduce((s, w) => s + (w.duration || 0), 0) + yoga.filter((y) => y.done).reduce((s, y) => s + (y.duration || 0), 0),
      weeks,
    };
  }, [workouts, yoga, today]);

  if (workouts === null) return <PageLoader label="Loading your fitness data…" />;

  const dayWorkouts = workouts.filter((w) => w.date === date);
  const dayYoga = yoga.filter((y) => y.date === date);
  const doneCount = dayWorkouts.filter((w) => w.done).length + dayYoga.filter((y) => y.done).length;
  const totalCount = dayWorkouts.length + dayYoga.length;

  return (
    <div className="space-y-5">
      {node}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Workout & Yoga</h1>
          <p className="text-[13px] text-[var(--muted)]">
            {formatDate(date, { weekday: true })} · {totalCount ? `${doneCount}/${totalCount} completed` : "Nothing logged yet"}
          </p>
        </div>
        <div className="flex gap-2">
          <button className="btn btn-soft" onClick={() => setYForm(emptyY(date))}>+ Yoga session</button>
          <button className="btn btn-primary" onClick={() => setWForm(emptyW(date))}>+ Exercise</button>
        </div>
      </div>

      {/* tabs + date nav */}
      <div className="card flex flex-wrap items-center gap-3 p-3">
        <div className="flex rounded-xl bg-[var(--card-2)] p-1">
          {(["workout", "yoga", "stats"] as Tab[]).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={cn(
                "rounded-lg px-3.5 py-1.5 text-[12.5px] font-medium capitalize transition",
                tab === t ? "bg-[var(--card)] text-[var(--ink)] shadow-sm" : "text-[var(--muted)] hover:text-[var(--ink)]"
              )}
            >
              {t === "yoga" ? "Yoga & meditation" : t}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1.5">
          <button className="btn btn-ghost px-2 py-1.5" onClick={() => setDate(key(addDays(date, -1)))}>‹</button>
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value || today)}
            className="rounded-lg border border-[var(--line)] bg-transparent px-2 py-1.5 text-[13px] font-medium text-[var(--ink)] outline-none"
          />
          <button className="btn btn-ghost px-2 py-1.5" onClick={() => setDate(key(addDays(date, 1)))}>›</button>
          {date !== today && <button className="btn btn-ghost py-1.5" onClick={() => setDate(today)}>Today</button>}
        </div>
        {totalCount > 0 && (
          <div className="ml-auto flex items-center gap-3">
            <div className="w-32"><ProgressBar value={(doneCount / totalCount) * 100} color="sage" height={7} /></div>
            <span className="text-[12px] font-semibold">{Math.round((doneCount / totalCount) * 100)}%</span>
          </div>
        )}
      </div>

      {/* ───────── WORKOUT TAB ───────── */}
      {tab === "workout" && (
        <div className="card p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold">Exercises · {formatDate(date, { short: true })}</h2>
            <button className="btn btn-soft py-1.5" onClick={() => setWForm(emptyW(date))}>+ Add exercise</button>
          </div>
          {dayWorkouts.length === 0 ? (
            <EmptyState
              title="No exercises logged"
              hint="Add your workout plan for this day — sets, reps, weight and duration."
              action={<button className="btn btn-primary" onClick={() => setWForm(emptyW(date))}>Add exercise</button>}
            />
          ) : (
            <ul className="space-y-2">
              {dayWorkouts.map((w) => (
                <li
                  key={w.id}
                  className={cn(
                    "group flex items-center gap-3 rounded-xl border px-4 py-3 transition",
                    w.done ? "border-transparent bg-[var(--sage)]" : "border-[var(--line)] bg-[var(--card-2)] hover:border-[var(--lavender)]"
                  )}
                >
                  <Check checked={w.done} onChange={() => void toggleW(w)} />
                  <div className="min-w-0 flex-1">
                    <p className={cn("text-[14px] font-medium", w.done && "line-through opacity-70")}>{w.name}</p>
                    <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[11.5px] text-[var(--muted)]">
                      <span className="chip bg-[var(--blue)] text-[var(--blue-deep)]">{w.category}</span>
                      {w.sets != null && <span>{w.sets} sets</span>}
                      {w.reps != null && <span>{w.reps} reps</span>}
                      {w.weight != null && <span>{w.weight} kg</span>}
                      {w.duration != null && <span>{w.duration} min</span>}
                      {w.notes && <span className="italic">“{w.notes}”</span>}
                    </div>
                  </div>
                  <div className="flex gap-1 opacity-0 transition group-hover:opacity-100 focus-within:opacity-100">
                    <button
                      className="rounded p-1.5 text-[var(--muted)] hover:text-[var(--ink)]"
                      onClick={() =>
                        setWForm({
                          id: w.id,
                          date: w.date,
                          name: w.name,
                          category: w.category,
                          sets: w.sets != null ? String(w.sets) : "",
                          reps: w.reps != null ? String(w.reps) : "",
                          weight: w.weight != null ? String(w.weight) : "",
                          duration: w.duration != null ? String(w.duration) : "",
                          notes: w.notes || "",
                        })
                      }
                    >
                      ✎
                    </button>
                    <button className="rounded p-1.5 text-[var(--muted)] hover:text-[var(--danger)]" onClick={() => removeW(w)}>🗑</button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* ───────── YOGA TAB ───────── */}
      {tab === "yoga" && (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="card p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-semibold">Yoga & mindfulness · {formatDate(date, { short: true })}</h2>
              <button className="btn btn-soft py-1.5" onClick={() => setYForm(emptyY(date))}>+ Add</button>
            </div>
            {dayYoga.length === 0 ? (
              <EmptyState
                title="No sessions logged"
                hint="Morning yoga, meditation, breathing exercises or stretching."
                action={<button className="btn btn-primary" onClick={() => setYForm(emptyY(date))}>Add session</button>}
              />
            ) : (
              <ul className="space-y-2">
                {dayYoga.map((y) => (
                  <li
                    key={y.id}
                    className={cn(
                      "group flex items-center gap-3 rounded-xl border px-4 py-3 transition",
                      y.done ? "border-transparent bg-[var(--lavender)]" : "border-[var(--line)] bg-[var(--card-2)] hover:border-[var(--lavender)]"
                    )}
                  >
                    <Check checked={y.done} onChange={() => void toggleY(y)} color="var(--lavender-deep)" />
                    <div className="min-w-0 flex-1">
                      <p className={cn("text-[14px] font-medium", y.done && "line-through opacity-70")}>{y.type}</p>
                      <p className="text-[11.5px] text-[var(--muted)]">
                        {y.duration != null ? `${y.duration} min` : "No duration set"}
                        {y.notes ? ` · ${y.notes}` : ""}
                      </p>
                    </div>
                    <div className="flex gap-1 opacity-0 transition group-hover:opacity-100">
                      <button
                        className="rounded p-1.5 text-[var(--muted)] hover:text-[var(--ink)]"
                        onClick={() => setYForm({ id: y.id, date: y.date, type: y.type, duration: y.duration != null ? String(y.duration) : "", notes: y.notes || "" })}
                      >
                        ✎
                      </button>
                      <button className="rounded p-1.5 text-[var(--muted)] hover:text-[var(--danger)]" onClick={() => removeY(y)}>🗑</button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="card p-5">
            <h2 className="text-sm font-semibold">Quick start</h2>
            <p className="mb-3 text-[12px] text-[var(--muted)]">One-tap logging for today</p>
            <div className="grid grid-cols-2 gap-2">
              {YOGA_TYPES.map((t) => (
                <button
                  key={t}
                  className="rounded-xl border border-[var(--line)] bg-[var(--card-2)] px-3 py-3 text-left text-[12.5px] font-medium transition hover:border-[var(--lavender-deep)] hover:bg-[var(--lavender)] hover:text-[var(--lavender-deep)]"
                  onClick={async () => {
                    try {
                      await api("/api/r/yoga", { method: "POST", body: { date: today, type: t, done: true, duration: 15 } });
                      toast(`${t} logged ✓`);
                      await load();
                    } catch (e: any) {
                      toast(e.message || "Could not log", "error");
                    }
                  }}
                >
                  {t}
                  <span className="mt-0.5 block text-[10.5px] font-normal text-[var(--muted)]">Tap to log 15 min</span>
                </button>
              ))}
            </div>
            <div className="mt-4 rounded-xl bg-[var(--card-2)] p-4">
              <p className="text-[12px] font-semibold">This week</p>
              <p className="mt-1 text-[11.5px] text-[var(--muted)]">
                {stats?.yogaWeek ?? 0} yoga sessions · {stats?.yogaMonth ?? 0} this month
              </p>
            </div>
          </div>
        </div>
      )}

      {/* ───────── STATS TAB ───────── */}
      {tab === "stats" && stats && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-5">
            <StatTile value={`${stats.weekDone}/${stats.weekTotal}`} label="This week" sub="workouts completed" color="sage" />
            <StatTile value={`${stats.monthDone}/${stats.monthTotal}`} label="This month" sub="workouts completed" color="blue" />
            <StatTile value={String(stats.totalDays)} label="Total days" sub="ever worked out" color="lavender" />
            <StatTile value={String(stats.streak)} label="Current streak" sub="consecutive days" color="pink" icon="🔥" />
            <StatTile value={`${stats.totalMinutes}m`} label="Total time" sub="workouts + yoga" color="beige" icon="⏱" />
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div className="card p-5">
              <h3 className="text-sm font-semibold">Weekly workout volume</h3>
              <p className="mb-3 text-[11.5px] text-[var(--muted)]">Completed sessions per week (last 8 weeks)</p>
              <div className="h-[200px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={stats.weeks} margin={{ top: 5, right: 4, left: -26, bottom: 0 }}>
                    <XAxis dataKey="label" tick={{ fontSize: 10, fill: "var(--muted)" }} axisLine={false} tickLine={false} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: "var(--muted)" }} axisLine={false} tickLine={false} width={36} />
                    <Tooltip
                      cursor={{ fill: "var(--card-2)" }}
                      contentStyle={{ background: "var(--card)", border: "1px solid var(--line)", borderRadius: 10, fontSize: 12 }}
                      formatter={(v: any) => [v, "Sessions"]}
                    />
                    <Bar dataKey="count" fill="var(--sage-deep)" radius={[5, 5, 3, 3]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="card p-5">
              <h3 className="text-sm font-semibold">Exercise history</h3>
              <p className="mb-3 text-[11.5px] text-[var(--muted)]">Most recent completed sessions</p>
              <ul className="max-h-[220px] space-y-2 overflow-y-auto pr-1">
                {workouts.filter((w) => w.done).slice(0, 12).map((w) => (
                  <li key={w.id} className="flex items-center justify-between rounded-lg bg-[var(--card-2)] px-3 py-2.5">
                    <div className="min-w-0">
                      <p className="truncate text-[12.5px] font-medium">{w.name}</p>
                      <p className="text-[10.5px] text-[var(--muted)]">{relDay(w.date)} · {w.category}</p>
                    </div>
                    <span className="chip bg-[var(--sage)] text-[var(--sage-deep)]">✓</span>
                  </li>
                ))}
                {workouts.filter((w) => w.done).length === 0 && (
                  <li className="py-6 text-center text-xs text-[var(--muted)]">No completed workouts yet</li>
                )}
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* workout modal */}
      <Modal open={!!wForm} onClose={() => setWForm(null)} title={wForm?.id ? "Edit exercise" : "Add exercise"}>
        {wForm && (
          <div className="space-y-4">
            <Field label="Exercise name *">
              <Input value={wForm.name} onChange={(e) => setWForm({ ...wForm, name: e.target.value })} placeholder="e.g. Bench Press" autoFocus />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Date">
                <Input type="date" value={wForm.date} onChange={(e) => setWForm({ ...wForm, date: e.target.value })} />
              </Field>
              <Field label="Category">
                <Select value={wForm.category} onChange={(e) => setWForm({ ...wForm, category: e.target.value })}>
                  {WORKOUT_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
                </Select>
              </Field>
            </div>
            <div className="grid grid-cols-4 gap-2">
              <Field label="Sets"><Input type="number" min="0" value={wForm.sets} onChange={(e) => setWForm({ ...wForm, sets: e.target.value })} placeholder="3" /></Field>
              <Field label="Reps"><Input type="number" min="0" value={wForm.reps} onChange={(e) => setWForm({ ...wForm, reps: e.target.value })} placeholder="12" /></Field>
              <Field label="Weight (kg)"><Input type="number" min="0" step="0.5" value={wForm.weight} onChange={(e) => setWForm({ ...wForm, weight: e.target.value })} placeholder="40" /></Field>
              <Field label="Min"><Input type="number" min="0" value={wForm.duration} onChange={(e) => setWForm({ ...wForm, duration: e.target.value })} placeholder="30" /></Field>
            </div>
            <Field label="Notes">
              <Textarea value={wForm.notes} onChange={(e) => setWForm({ ...wForm, notes: e.target.value })} placeholder="How did it feel?" />
            </Field>
            <div className="flex justify-between gap-2">
              {wForm.id ? <button className="btn btn-danger" onClick={() => { const w = workouts?.find((x) => x.id === wForm.id); if (w) removeW(w); setWForm(null); }}>Delete</button> : <span />}
              <div className="flex gap-2">
                <button className="btn btn-ghost" onClick={() => setWForm(null)}>Cancel</button>
                <button className="btn btn-primary" onClick={() => void saveW()} disabled={busy}>{busy ? "Saving…" : "Save"}</button>
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* yoga modal */}
      <Modal open={!!yForm} onClose={() => setYForm(null)} title={yForm?.id ? "Edit session" : "Add yoga / mindfulness session"}>
        {yForm && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Type">
                <Select value={yForm.type} onChange={(e) => setYForm({ ...yForm, type: e.target.value })}>
                  {YOGA_TYPES.map((t) => <option key={t}>{t}</option>)}
                </Select>
              </Field>
              <Field label="Date">
                <Input type="date" value={yForm.date} onChange={(e) => setYForm({ ...yForm, date: e.target.value })} />
              </Field>
            </div>
            <Field label="Duration (minutes)">
              <Input type="number" min="0" value={yForm.duration} onChange={(e) => setYForm({ ...yForm, duration: e.target.value })} placeholder="20" />
            </Field>
            <Field label="Notes">
              <Textarea value={yForm.notes} onChange={(e) => setYForm({ ...yForm, notes: e.target.value })} placeholder="Notes…" />
            </Field>
            <div className="flex justify-between gap-2">
              {yForm.id ? <button className="btn btn-danger" onClick={() => { const y = yoga.find((x) => x.id === yForm.id); if (y) removeY(y); setYForm(null); }}>Delete</button> : <span />}
              <div className="flex gap-2">
                <button className="btn btn-ghost" onClick={() => setYForm(null)}>Cancel</button>
                <button className="btn btn-primary" onClick={() => void saveY()} disabled={busy}>{busy ? "Saving…" : "Save"}</button>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

function StatTile({ value, label, sub, color, icon }: { value: string; label: string; sub: string; color: string; icon?: string }) {
  return (
    <div className="card p-4">
      <div className="flex items-center gap-2">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg text-sm font-bold" style={{ background: `var(--${color})`, color: `var(--${color}-deep)` }}>
          {icon ?? "💪"}
        </span>
        <div className="min-w-0">
          <p className="truncate text-lg font-semibold leading-none">{value}</p>
          <p className="mt-1 truncate text-[11px] font-medium text-[var(--muted)]">{label}</p>
        </div>
      </div>
      <p className="mt-2 text-[11px] text-[var(--muted)]">{sub}</p>
    </div>
  );
}
