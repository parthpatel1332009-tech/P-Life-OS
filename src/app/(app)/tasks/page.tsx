"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from "recharts";
import type { Task } from "@/lib/db/schema";
import { api, addDays, cn, eachDay, formatDate, monthName, pct, todayStr, weekRange, monthRange, relDay, parseDate } from "@/lib/client";
import { EmptyState, Field, Input, Modal, PageLoader, PriorityBadge, ProgressBar, Select, STATUS_LABEL, StatusBadge, Textarea, toast, useConfirm, Check } from "@/components/ui";

const TASK_CATEGORIES = ["Study", "College", "Work", "Personal", "Health", "Finance", "Other"];
const PRIORITIES = ["high", "medium", "low"];
const STATUSES = ["not_started", "in_progress", "completed"];
type View = "day" | "week" | "month" | "year" | "kanban";

const pad = (n: number) => String(n).padStart(2, "0");
const key = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

type FormState = {
  id?: string;
  title: string;
  description: string;
  category: string;
  priority: string;
  status: string;
  startDate: string;
  dueDate: string;
  startTime: string;
  endTime: string;
  notes: string;
};

const emptyForm = (defaults: Partial<FormState> = {}): FormState => ({
  title: "",
  description: "",
  category: "Personal",
  priority: "medium",
  status: "not_started",
  startDate: todayStr(),
  dueDate: todayStr(),
  startTime: "",
  endTime: "",
  notes: "",
  ...defaults,
});

export default function TasksPage() {
  const [tasks, setTasks] = useState<Task[] | null>(null);
  const [view, setView] = useState<View>("day");
  const [anchor, setAnchor] = useState(todayStr()); // navigated date/week/month/year center
  const [fPriority, setFPriority] = useState("all");
  const [fCategory, setFCategory] = useState("all");
  const [fStatus, setFStatus] = useState("all");
  const [fDone, setFDone] = useState("all"); // completed | pending
  const [form, setForm] = useState<FormState | null>(null);
  const [busy, setBusy] = useState(false);
  const [dragId, setDragId] = useState<string | null>(null);
  const { confirm, node } = useConfirm();
  const today = todayStr();

  const load = useCallback(async () => {
    try {
      const d = await api<{ items: Task[] }>("/api/r/tasks");
      setTasks(d.items);
    } catch (e: any) {
      toast(e.message || "Failed to load tasks", "error");
      setTasks([]);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    if (p.get("new") === "1") setForm(emptyForm());
  }, []);

  const filtered = useMemo(() => {
    let list = tasks || [];
    if (fPriority !== "all") list = list.filter((t) => t.priority === fPriority);
    if (fCategory !== "all") list = list.filter((t) => t.category === fCategory);
    if (fStatus !== "all") list = list.filter((t) => t.status === fStatus);
    if (fDone === "completed") list = list.filter((t) => t.status === "completed");
    if (fDone === "pending") list = list.filter((t) => t.status !== "completed");
    return list;
  }, [tasks, fPriority, fCategory, fStatus, fDone]);

  const setStatus = async (t: Task, status: string) => {
    const prev = tasks;
    setTasks((list) => (list || []).map((x) => (x.id === t.id ? { ...x, status: status as Task["status"] } : x)));
    try {
      await api(`/api/r/tasks/${t.id}`, { method: "PATCH", body: { status } });
    } catch (e: any) {
      toast(e.message || "Could not update", "error");
      setTasks(prev);
    }
  };

  const toggleComplete = (t: Task) => void setStatus(t, t.status === "completed" ? "not_started" : "completed");

  const saveForm = async () => {
    if (!form) return;
    if (!form.title.trim()) return toast("Task name is required", "error");
    setBusy(true);
    try {
      const body = {
        ...form,
        description: form.description || null,
        startDate: form.startDate || null,
        dueDate: form.dueDate || null,
        startTime: form.startTime || null,
        endTime: form.endTime || null,
        notes: form.notes || null,
      };
      if (form.id) {
        await api(`/api/r/tasks/${form.id}`, { method: "PATCH", body });
        toast("Task updated");
      } else {
        await api("/api/r/tasks", { method: "POST", body });
        toast("Task created");
      }
      setForm(null);
      await load();
    } catch (e: any) {
      toast(e.message || "Could not save", "error");
    } finally {
      setBusy(false);
    }
  };

  const removeTask = (t: Task) => {
    confirm(`"${t.title}" will be permanently deleted.`, async () => {
      try {
        await api(`/api/r/tasks/${t.id}`, { method: "DELETE" });
        toast("Task deleted");
        await load();
      } catch (e: any) {
        toast(e.message || "Could not delete", "error");
      }
    });
  };

  /* ── ranges ── */
  const [weekStart, weekEnd] = weekRange(anchor);
  const [monthStart, monthEnd] = monthRange(anchor);
  const year = Number(anchor.slice(0, 4));

  const inRange = (list: Task[], start: string, end: string) =>
    list.filter((t) => t.dueDate && t.dueDate >= start && t.dueDate <= end);

  const rangeStats = (list: Task[]) => {
    const done = list.filter((t) => t.status === "completed").length;
    return { done, total: list.length, percent: pct(done, list.length) };
  };

  /* ── navigation ── */
  const step = (dir: number) => {
    if (view === "day") setAnchor(key(addDays(anchor, dir)));
    else if (view === "week") setAnchor(key(addDays(anchor, dir * 7)));
    else if (view === "month") {
      const d = parseDate(anchor);
      setAnchor(key(new Date(d.getFullYear(), d.getMonth() + dir, 1)));
    } else {
      setAnchor(`${year + dir}-01-01`);
    }
  };

  const rangeLabel =
    view === "day"
      ? formatDate(anchor, { weekday: true })
      : view === "week"
        ? `${formatDate(weekStart, { short: true })} – ${formatDate(weekEnd, { short: true, })}`
        : view === "month"
          ? `${monthName(Number(anchor.slice(5, 7)))} ${anchor.slice(0, 4)}`
          : `${year}`;

  if (tasks === null) return <PageLoader label="Loading tasks…" />;

  const dayTasks = filtered.filter((t) => t.dueDate === anchor);
  const overdueTasks = filtered.filter((t) => t.status !== "completed" && t.dueDate && t.dueDate < today);

  return (
    <div className="space-y-5">
      {node}

      {/* header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Work & Tasks</h1>
          <p className="text-[13px] text-[var(--muted)]">
            {filtered.length} tasks · {filtered.filter((t) => t.status === "completed").length} completed
          </p>
        </div>
        <button className="btn btn-primary" onClick={() => setForm(emptyForm())}>+ New Task</button>
      </div>

      {/* view tabs + navigator + filters */}
      <div className="card flex flex-wrap items-center gap-3 p-3">
        <div className="flex rounded-xl bg-[var(--card-2)] p-1">
          {(["day", "week", "month", "year", "kanban"] as View[]).map((v) => (
            <button
              key={v}
              onClick={() => setView(v)}
              className={cn(
                "rounded-lg px-3 py-1.5 text-[12.5px] font-medium capitalize transition",
                view === v ? "bg-[var(--card)] text-[var(--ink)] shadow-sm" : "text-[var(--muted)] hover:text-[var(--ink)]"
              )}
            >
              {v === "day" ? "Daily" : v === "week" ? "Weekly" : v === "month" ? "Monthly" : v === "year" ? "Yearly" : "Kanban"}
            </button>
          ))}
        </div>

        {view !== "kanban" && (
          <div className="flex items-center gap-1.5">
            <button className="btn btn-ghost px-2 py-1.5" onClick={() => step(-1)} aria-label="Previous">‹</button>
            <span className="min-w-[150px] text-center text-[13px] font-semibold">{rangeLabel}</span>
            <button className="btn btn-ghost px-2 py-1.5" onClick={() => step(1)} aria-label="Next">›</button>
            <button className="btn btn-ghost py-1.5" onClick={() => setAnchor(today)}>Today</button>
          </div>
        )}

        <div className="ml-auto flex flex-wrap items-center gap-2">
          <Select value={fPriority} onChange={(e) => setFPriority(e.target.value)} className="w-auto py-1.5 text-xs">
            <option value="all">All priorities</option>
            {PRIORITIES.map((p) => <option key={p} value={p}>{p}</option>)}
          </Select>
          <Select value={fCategory} onChange={(e) => setFCategory(e.target.value)} className="w-auto py-1.5 text-xs">
            <option value="all">All categories</option>
            {TASK_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
          </Select>
          <Select value={fStatus} onChange={(e) => setFStatus(e.target.value)} className="w-auto py-1.5 text-xs">
            <option value="all">All statuses</option>
            {STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
          </Select>
          <Select value={fDone} onChange={(e) => setFDone(e.target.value)} className="w-auto py-1.5 text-xs">
            <option value="all">All</option>
            <option value="pending">Pending</option>
            <option value="completed">Completed</option>
          </Select>
        </div>
      </div>

      {/* overdue banner */}
      {overdueTasks.length > 0 && view !== "kanban" && (
        <div className="flex items-center gap-3 rounded-xl border border-[var(--danger)]/30 bg-[var(--danger-soft)] px-4 py-3">
          <span className="text-lg">⚠️</span>
          <div className="flex-1">
            <p className="text-[13px] font-semibold text-[var(--danger)]">{overdueTasks.length} overdue task{overdueTasks.length > 1 ? "s" : ""}</p>
            <p className="truncate text-[12px] text-[var(--muted)]">{overdueTasks.slice(0, 3).map((t) => t.title).join(" · ")}</p>
          </div>
          <button className="btn btn-ghost" onClick={() => { setView("day"); setAnchor(overdueTasks[0].dueDate || today); }}>
            Review
          </button>
        </div>
      )}

      {/* ─────────── DAILY ─────────── */}
      {view === "day" && (
        <div className="grid gap-4 lg:grid-cols-[1.5fr_1fr]">
          <TaskListCard
            title={`Tasks for ${formatDate(anchor, { short: true, weekday: true })}`}
            tasks={dayTasks}
            onToggle={toggleComplete}
            onEdit={(t) => setForm(formFrom(t))}
            onDelete={removeTask}
            onStatus={setStatus}
            emptyHint="Nothing due this day — enjoy the space or plan ahead."
            action={<button className="btn btn-soft py-1.5" onClick={() => setForm(emptyForm({ dueDate: anchor, startDate: anchor }))}>+ Add task</button>}
          />
          <div className="space-y-4">
            <div className="card p-5">
              <h3 className="text-sm font-semibold">Daily completion</h3>
              <div className="mt-3 flex items-center gap-4">
                <div className="flex-1">
                  <ProgressBar value={rangeStats(dayTasks).percent} color="lavender" height={10} />
                </div>
                <span className="text-lg font-semibold">{rangeStats(dayTasks).percent}%</span>
              </div>
              <p className="mt-2 text-[12px] text-[var(--muted)]">
                {rangeStats(dayTasks).done} of {rangeStats(dayTasks).total} completed
              </p>
            </div>
            <TaskListCard
              title="Pending"
              tasks={filtered.filter((t) => t.status !== "completed" && (!t.dueDate || t.dueDate >= anchor)).slice(0, 8)}
              onToggle={toggleComplete}
              onEdit={(t) => setForm(formFrom(t))}
              onDelete={removeTask}
              onStatus={setStatus}
              compact
              emptyHint="No pending tasks. You're clear! 🎉"
            />
          </div>
        </div>
      )}

      {/* ─────────── WEEKLY ─────────── */}
      {view === "week" && (
        <div>
          <div className="mb-3 flex items-center justify-between">
            <p className="text-[13px] text-[var(--muted)]">
              Weekly progress: <b className="text-[var(--ink)]">{rangeStats(inRange(filtered, weekStart, weekEnd)).percent}%</b>{" "}
              ({rangeStats(inRange(filtered, weekStart, weekEnd)).done}/{rangeStats(inRange(filtered, weekStart, weekEnd)).total})
            </p>
            <div className="w-48">
              <ProgressBar value={rangeStats(inRange(filtered, weekStart, weekEnd)).percent} color="blue" height={7} />
            </div>
          </div>
          <div className="grid gap-3 overflow-x-auto md:grid-cols-7">
            {eachDay(weekStart, weekEnd).map((day) => {
              const dayTasks2 = filtered.filter((t) => t.dueDate === day);
              const isToday = day === today;
              return (
                <div key={day} className={cn("card min-w-[130px] p-3", isToday && "ring-2 ring-[var(--lavender-deep)]")}>
                  <p className={cn("mb-2 text-center text-[12px] font-semibold", isToday && "text-[var(--lavender-deep)]")}>
                    {formatDate(day, { short: true })} {isToday && "•"}
                  </p>
                  <ul className="space-y-1.5">
                    {dayTasks2.map((t) => (
                      <li
                        key={t.id}
                        className={cn(
                          "cursor-pointer rounded-lg border px-2 py-1.5 text-[11.5px] transition hover:border-[var(--lavender)]",
                          t.status === "completed" ? "border-transparent bg-[var(--sage)] opacity-70" : "border-[var(--line)] bg-[var(--card-2)]"
                        )}
                        onClick={() => setForm(formFrom(t))}
                      >
                        <p className={cn("truncate font-medium", t.status === "completed" && "line-through")}>{t.title}</p>
                        <div className="mt-1 flex items-center justify-between">
                          <PriorityBadge priority={t.priority} />
                          <span
                            role="checkbox"
                            aria-checked={t.status === "completed"}
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleComplete(t);
                            }}
                            className="cursor-pointer"
                          >
                            <Check checked={t.status === "completed"} onChange={() => toggleComplete(t)} size={16} />
                          </span>
                        </div>
                      </li>
                    ))}
                    {dayTasks2.length === 0 && (
                      <li className="py-3 text-center text-[10.5px] text-[var(--muted)]">—</li>
                    )}
                  </ul>
                  <button
                    className="mt-1.5 w-full rounded-lg py-1 text-[11px] text-[var(--muted)] transition hover:bg-[var(--lavender)] hover:text-[var(--lavender-deep)]"
                    onClick={() => setForm(emptyForm({ dueDate: day, startDate: day }))}
                  >
                    + Add
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ─────────── MONTHLY ─────────── */}
      {view === "month" && (
        <div className="grid gap-4 lg:grid-cols-[1.6fr_1fr]">
          <div className="card p-4">
            <MonthGrid
              anchor={anchor}
              tasks={filtered}
              onSelectDay={(d) => { setView("day"); setAnchor(d); }}
              onToggle={toggleComplete}
            />
          </div>
          <div className="space-y-4">
            <div className="card p-5">
              <h3 className="text-sm font-semibold">Monthly goals</h3>
              <div className="mt-3 flex items-center gap-4">
                <div className="flex-1"><ProgressBar value={rangeStats(inRange(filtered, monthStart, monthEnd)).percent} color="sage" height={10} /></div>
                <span className="text-lg font-semibold">{rangeStats(inRange(filtered, monthStart, monthEnd)).percent}%</span>
              </div>
              <p className="mt-2 text-[12px] text-[var(--muted)]">
                {rangeStats(inRange(filtered, monthStart, monthEnd)).done} of {rangeStats(inRange(filtered, monthStart, monthEnd)).total} tasks completed this month
              </p>
            </div>
            <TaskListCard
              title="This month's tasks"
              tasks={inRange(filtered, monthStart, monthEnd)}
              onToggle={toggleComplete}
              onEdit={(t) => setForm(formFrom(t))}
              onDelete={removeTask}
              onStatus={setStatus}
              emptyHint="No tasks due this month yet."
              action={<button className="btn btn-soft py-1.5" onClick={() => setForm(emptyForm({ dueDate: `${anchor.slice(0, 7)}-01` }))}>+ Add</button>}
            />
          </div>
        </div>
      )}

      {/* ─────────── YEARLY ─────────── */}
      {view === "year" && (
        <div className="space-y-4">
          <div className="grid gap-4 md:grid-cols-3">
            <div className="card p-5 md:col-span-2">
              <div className="mb-3 flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold">Annual productivity</h3>
                  <p className="text-[11px] text-[var(--muted)]">Monthly task completion in {year}</p>
                </div>
                <span className="text-xl font-semibold">
                  {rangeStats(inRange(filtered, `${year}-01-01`, `${year}-12-31`)).percent}%
                </span>
              </div>
              <YearBars year={year} tasks={filtered} />
            </div>
            <div className="card p-5">
              <h3 className="text-sm font-semibold">Year at a glance</h3>
              <div className="mt-3 space-y-2 text-[12.5px]">
                {[
                  ["Total tasks", rangeStats(inRange(filtered, `${year}-01-01`, `${year}-12-31`)).total],
                  ["Completed", rangeStats(inRange(filtered, `${year}-01-01`, `${year}-12-31`)).done],
                  ["Pending", rangeStats(inRange(filtered, `${year}-01-01`, `${year}-12-31`)).total - rangeStats(inRange(filtered, `${year}-01-01`, `${year}-12-31`)).done],
                ].map(([label, value]) => (
                  <div key={String(label)} className="flex items-center justify-between rounded-lg bg-[var(--card-2)] px-3 py-2.5">
                    <span className="text-[var(--muted)]">{label}</span>
                    <b>{value}</b>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {Array.from({ length: 12 }, (_, m) => {
              const start = `${year}-${pad(m + 1)}-01`;
              const end = `${year}-${pad(m + 1)}-31`;
              const list = inRange(filtered, start, end);
              const st = rangeStats(list);
              return (
                <button
                  key={m}
                  className="card p-4 text-left transition hover:border-[var(--lavender)]"
                  onClick={() => { setView("month"); setAnchor(`${year}-${pad(m + 1)}-01`); }}
                >
                  <div className="flex items-center justify-between">
                    <p className="text-[13px] font-semibold">{monthName(m + 1, true)}</p>
                    <span className="text-[11px] font-semibold text-[var(--muted)]">{st.percent}%</span>
                  </div>
                  <div className="mt-2"><ProgressBar value={st.percent} color={st.percent >= 80 ? "sage" : st.percent >= 40 ? "lavender" : "pink"} height={6} /></div>
                  <p className="mt-2 text-[11px] text-[var(--muted)]">{st.done}/{st.total} tasks</p>
                  {list.slice(0, 2).map((t) => (
                    <p key={t.id} className="mt-1 truncate text-[11px] text-[var(--ink)]">• {t.title}</p>
                  ))}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* ─────────── KANBAN ─────────── */}
      {view === "kanban" && (
        <div className="grid gap-4 md:grid-cols-3">
          {(["not_started", "in_progress", "completed"] as const).map((col) => {
            const list = filtered.filter((t) => t.status === col);
            return (
              <div
                key={col}
                className="rounded-2xl border border-[var(--line)] bg-[var(--card-2)] p-3"
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (dragId) {
                    const t = (tasks || []).find((x) => x.id === dragId);
                    if (t && t.status !== col) void setStatus(t, col);
                    setDragId(null);
                  }
                }}
              >
                <div className="mb-3 flex items-center justify-between px-1">
                  <p className="text-[13px] font-semibold">{STATUS_LABEL[col]}</p>
                  <span className="chip bg-[var(--card)] text-[var(--muted)]">{list.length}</span>
                </div>
                <div className="min-h-[180px] space-y-2.5">
                  {list.map((t) => (
                    <div
                      key={t.id}
                      draggable
                      onDragStart={() => setDragId(t.id)}
                      onDragEnd={() => setDragId(null)}
                      className={cn(
                        "card cursor-grab p-3.5 active:cursor-grabbing",
                        dragId === t.id && "opacity-50",
                        t.status === "completed" && "opacity-80"
                      )}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className={cn("text-[13px] font-medium leading-snug", t.status === "completed" && "line-through")}>
                          {t.title}
                        </p>
                        <PriorityBadge priority={t.priority} />
                      </div>
                      <p className="mt-1.5 text-[11px] text-[var(--muted)]">
                        {t.category}{t.dueDate ? ` · ${relDay(t.dueDate)}` : ""}
                      </p>
                      <div className="mt-2.5 flex items-center justify-between">
                        <Select
                          value={t.status}
                          onChange={(e) => void setStatus(t, e.target.value)}
                          className="w-auto py-1 text-[11px]"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
                        </Select>
                        <div className="flex gap-1">
                          <button className="rounded p-1 text-[var(--muted)] hover:text-[var(--ink)]" onClick={() => setForm(formFrom(t))} aria-label="Edit">✎</button>
                          <button className="rounded p-1 text-[var(--muted)] hover:text-[var(--danger)]" onClick={() => removeTask(t)} aria-label="Delete">🗑</button>
                        </div>
                      </div>
                    </div>
                  ))}
                  {list.length === 0 && (
                    <p className="py-8 text-center text-[11.5px] text-[var(--muted)]">Drop tasks here</p>
                  )}
                </div>
                <button
                  className="mt-2 w-full rounded-xl border border-dashed border-[var(--line)] py-2 text-[12px] text-[var(--muted)] transition hover:border-[var(--lavender-deep)] hover:text-[var(--lavender-deep)]"
                  onClick={() => setForm(emptyForm({ status: col }))}
                >
                  + Add task
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* modal */}
      <Modal open={!!form} onClose={() => setForm(null)} title={form?.id ? "Edit task" : "New task"} wide>
        {form && (
          <div className="space-y-4">
            <Field label="Task name *">
              <Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g. Finish DB assignment" autoFocus />
            </Field>
            <Field label="Description">
              <Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Optional details…" />
            </Field>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Field label="Category">
                <Select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                  {TASK_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
                </Select>
              </Field>
              <Field label="Priority">
                <Select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}>
                  {PRIORITIES.map((p) => <option key={p} value={p}>{p}</option>)}
                </Select>
              </Field>
              <Field label="Status">
                <Select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                  {STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
                </Select>
              </Field>
              <Field label="Due date">
                <Input type="date" value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} />
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Field label="Start date">
                <Input type="date" value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} />
              </Field>
              <Field label="Start time">
                <Input type="time" value={form.startTime} onChange={(e) => setForm({ ...form, startTime: e.target.value })} />
              </Field>
              <Field label="End time">
                <Input type="time" value={form.endTime} onChange={(e) => setForm({ ...form, endTime: e.target.value })} />
              </Field>
            </div>
            <Field label="Notes">
              <Textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Any extra notes…" />
            </Field>
            <div className="flex justify-between gap-2 pt-1">
              {form.id ? (
                <button className="btn btn-danger" onClick={() => { removeTask({ ...(form as any), userId: "" } as Task); setForm(null); }}>
                  Delete
                </button>
              ) : <span />}
              <div className="flex gap-2">
                <button className="btn btn-ghost" onClick={() => setForm(null)}>Cancel</button>
                <button className="btn btn-primary" onClick={() => void saveForm()} disabled={busy}>
                  {busy ? "Saving…" : form.id ? "Save changes" : "Create task"}
                </button>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

function formFrom(t: Task): FormState {
  return {
    id: t.id,
    title: t.title,
    description: t.description || "",
    category: t.category,
    priority: t.priority,
    status: t.status,
    startDate: t.startDate || "",
    dueDate: t.dueDate || "",
    startTime: t.startTime || "",
    endTime: t.endTime || "",
    notes: t.notes || "",
  };
}

/* ───────────── task list card ───────────── */

function TaskListCard({
  title,
  tasks,
  onToggle,
  onEdit,
  onDelete,
  onStatus,
  emptyHint,
  action,
  compact,
}: {
  title: string;
  tasks: Task[];
  onToggle: (t: Task) => void;
  onEdit: (t: Task) => void;
  onDelete: (t: Task) => void;
  onStatus: (t: Task, s: string) => Promise<void>;
  emptyHint: string;
  action?: React.ReactNode;
  compact?: boolean;
}) {
  const sorted = [...tasks].sort((a, b) => {
    if (a.status === "completed" && b.status !== "completed") return 1;
    if (b.status === "completed" && a.status !== "completed") return -1;
    return (a.dueDate || "9999") < (b.dueDate || "9999") ? -1 : 1;
  });
  return (
    <div className="card p-5">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-sm font-semibold">{title}</h3>
        {action}
      </div>
      {sorted.length === 0 ? (
        <p className="py-6 text-center text-xs text-[var(--muted)]">{emptyHint}</p>
      ) : (
        <ul className="space-y-2">
          {sorted.map((t) => (
            <li
              key={t.id}
              className={cn(
                "group flex items-center gap-3 rounded-xl border px-3.5 py-3 transition",
                t.status === "completed" ? "border-transparent bg-[var(--sage)]" : "border-[var(--line)] bg-[var(--card-2)] hover:border-[var(--lavender)]"
              )}
            >
              <Check checked={t.status === "completed"} onChange={() => onToggle(t)} />
              <div className="min-w-0 flex-1" onClick={() => onEdit(t)}>
                <p className={cn("truncate text-[13.5px] font-medium cursor-pointer", t.status === "completed" && "line-through opacity-70")}>
                  {t.title}
                </p>
                {!compact && (
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-[var(--muted)]">
                    <span>{t.category}</span>
                    {t.dueDate && <span>· {relDay(t.dueDate)}</span>}
                    {t.startTime && <span>· {t.startTime}{t.endTime ? `–${t.endTime}` : ""}</span>}
                    {t.status !== "completed" && <StatusBadge status={t.status} />}
                  </div>
                )}
              </div>
              <PriorityBadge priority={t.priority} />
              <div className="flex shrink-0 gap-1 opacity-0 transition group-hover:opacity-100 focus-within:opacity-100">
                <button className="rounded p-1 text-[var(--muted)] hover:text-[var(--ink)]" onClick={() => onEdit(t)} aria-label="Edit">✎</button>
                <button className="rounded p-1 text-[var(--muted)] hover:text-[var(--danger)]" onClick={() => onDelete(t)} aria-label="Delete">🗑</button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/* ───────────── month grid ───────────── */

function MonthGrid({
  anchor,
  tasks,
  onSelectDay,
  onToggle,
}: {
  anchor: string;
  tasks: Task[];
  onSelectDay: (d: string) => void;
  onToggle: (t: Task) => void;
}) {
  const y = Number(anchor.slice(0, 4));
  const m = Number(anchor.slice(5, 7));
  const first = new Date(y, m - 1, 1);
  const dim = new Date(y, m, 0).getDate();
  const offset = (first.getDay() + 6) % 7;
  const today = todayStr();
  const cells: Array<string | null> = [...Array(offset).fill(null), ...Array.from({ length: dim }, (_, i) => `${anchor.slice(0, 7)}-${pad(i + 1)}`)];

  return (
    <div>
      <div className="mb-2 grid grid-cols-7 gap-1.5 text-center text-[11px] font-semibold text-[var(--muted)]">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => <span key={d}>{d}</span>)}
      </div>
      <div className="grid grid-cols-7 gap-1.5">
        {cells.map((day, i) => {
          if (!day) return <div key={`e${i}`} />;
          const dayTasks = tasks.filter((t) => t.dueDate === day);
          const doneCount = dayTasks.filter((t) => t.status === "completed").length;
          const isToday = day === today;
          return (
            <button
              key={day}
              onClick={() => onSelectDay(day)}
              className={cn(
                "min-h-[86px] rounded-xl border p-1.5 text-left transition hover:border-[var(--lavender-deep)]",
                isToday ? "border-[var(--lavender-deep)] bg-[var(--lavender)]" : "border-[var(--line)] bg-[var(--card-2)]"
              )}
            >
              <span className={cn("text-[11.5px] font-semibold", isToday && "text-[var(--lavender-deep)]")}>{Number(day.slice(8))}</span>
              <div className="mt-1 space-y-0.5">
                {dayTasks.slice(0, 2).map((t) => (
                  <span
                    key={t.id}
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggle(t);
                    }}
                    className={cn(
                      "block truncate rounded px-1 py-0.5 text-[9.5px] font-medium",
                      t.status === "completed" ? "bg-[var(--sage)] text-[var(--sage-deep)] line-through" : "bg-[var(--card)] text-[var(--ink)]"
                    )}
                  >
                    {t.title}
                  </span>
                ))}
                {dayTasks.length > 2 && (
                  <span className="block px-1 text-[9px] text-[var(--muted)]">+{dayTasks.length - 2} more</span>
                )}
                {dayTasks.length > 0 && doneCount === dayTasks.length && (
                  <span className="block px-1 text-[9px] text-[var(--sage-deep)]">✓ done</span>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* ───────────── year bars ───────────── */

function YearBars({ year, tasks }: { year: number; tasks: Task[] }) {
  const data = Array.from({ length: 12 }, (_, m) => {
    const start = `${year}-${pad(m + 1)}-01`;
    const end = `${year}-${pad(m + 1)}-31`;
    const list = tasks.filter((t) => t.dueDate && t.dueDate >= start && t.dueDate <= end);
    const done = list.filter((t) => t.status === "completed").length;
    return { month: monthName(m + 1, true), percent: list.length ? Math.round((done / list.length) * 100) : 0 };
  });
  return (
    <div className="h-[190px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 5, right: 4, left: -24, bottom: 0 }}>
          <XAxis dataKey="month" tick={{ fontSize: 10, fill: "var(--muted)" }} axisLine={false} tickLine={false} />
          <YAxis domain={[0, 100]} tick={{ fontSize: 10, fill: "var(--muted)" }} axisLine={false} tickLine={false} width={36} />
          <Tooltip
            cursor={{ fill: "var(--card-2)" }}
            contentStyle={{ background: "var(--card)", border: "1px solid var(--line)", borderRadius: 10, fontSize: 12 }}
            formatter={(v: any) => [`${v}%`, "Completed"]}
          />
          <Bar dataKey="percent" fill="var(--blue-deep)" radius={[4, 4, 2, 2]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
