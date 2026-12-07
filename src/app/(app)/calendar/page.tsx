"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import type { CalendarEvent, Task } from "@/lib/db/schema";
import { api, addDays, cn, eachDay, formatDate, monthName, todayStr, weekRange, relDay, parseDate } from "@/lib/client";
import { EmptyState, Field, Input, Modal, PageLoader, Select, Textarea, toast, useConfirm, Check, COLOR_VAR } from "@/components/ui";

const EVENT_TYPES = ["event", "workout", "reminder", "task"] as const;
const COLORS = ["lavender", "pink", "sage", "blue", "beige"];
const REMINDERS = [
  ["none", "No reminder"],
  ["10m", "10 minutes before"],
  ["30m", "30 minutes before"],
  ["1h", "1 hour before"],
  ["1d", "1 day before"],
];

const pad = (n: number) => String(n).padStart(2, "0");
const key = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

type View = "week" | "month" | "year";
type FormState = {
  id?: string;
  title: string;
  date: string;
  startTime: string;
  endTime: string;
  type: string;
  color: string;
  reminder: string;
  notes: string;
};

const emptyForm = (date: string): FormState => ({
  title: "",
  date,
  startTime: "",
  endTime: "",
  type: "event",
  color: "lavender",
  reminder: "none",
  notes: "",
});

export default function CalendarPage() {
  const [events, setEvents] = useState<CalendarEvent[] | null>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [view, setView] = useState<View>("month");
  const [anchor, setAnchor] = useState(todayStr());
  const [form, setForm] = useState<FormState | null>(null);
  const [detail, setDetail] = useState<{ date: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [dragId, setDragId] = useState<string | null>(null);
  const { confirm, node } = useConfirm();
  const today = todayStr();

  const load = useCallback(async () => {
    try {
      const [e, t] = await Promise.all([
        api<{ items: CalendarEvent[] }>(`/api/r/events?from=${key(addDays(todayStr(), -180))}&to=${key(addDays(todayStr(), 540))}`),
        api<{ items: Task[] }>("/api/r/tasks"),
      ]);
      setEvents(e.items);
      setTasks(t.items);
    } catch (err: any) {
      toast(err.message || "Failed to load calendar", "error");
      setEvents([]);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    if (p.get("new") === "1") setForm(emptyForm(todayStr()));
  }, []);

  const saveForm = async () => {
    if (!form) return;
    if (!form.title.trim()) return toast("Event title is required", "error");
    setBusy(true);
    try {
      const body = { ...form, notes: form.notes || null, startTime: form.startTime || null, endTime: form.endTime || null };
      if (form.id) {
        await api(`/api/r/events/${form.id}`, { method: "PATCH", body });
        toast("Event updated");
      } else {
        await api("/api/r/events", { method: "POST", body });
        toast("Event added");
      }
      setForm(null);
      await load();
    } catch (e: any) {
      toast(e.message || "Could not save event", "error");
    } finally {
      setBusy(false);
    }
  };

  const removeEvent = (e: CalendarEvent) => {
    confirm(`"${e.title}" will be deleted.`, async () => {
      try {
        await api(`/api/r/events/${e.id}`, { method: "DELETE" });
        toast("Event deleted");
        setForm(null);
        await load();
      } catch (err: any) {
        toast(err.message || "Could not delete", "error");
      }
    });
  };

  const moveEvent = async (id: string, date: string) => {
    const prev = events;
    setEvents((list) => (list || []).map((e) => (e.id === id ? { ...e, date } : e)));
    try {
      await api(`/api/r/events/${id}`, { method: "PATCH", body: { date } });
      toast(`Moved to ${formatDate(date, { short: true })}`);
    } catch (err: any) {
      toast(err.message || "Could not move event", "error");
      setEvents(prev);
    }
  };

  const toggleTask = async (t: Task) => {
    const next = t.status === "completed" ? "not_started" : "completed";
    setTasks((list) => list.map((x) => (x.id === t.id ? { ...x, status: next as Task["status"] } : x)));
    try {
      await api(`/api/r/tasks/${t.id}`, { method: "PATCH", body: { status: next } });
    } catch (err: any) {
      toast(err.message || "Could not update task", "error");
      void load();
    }
  };

  /* navigation */
  const step = (dir: number) => {
    const d = parseDate(anchor);
    if (view === "week") setAnchor(key(addDays(anchor, dir * 7)));
    else if (view === "month") setAnchor(key(new Date(d.getFullYear(), d.getMonth() + dir, 1)));
    else setAnchor(`${d.getFullYear() + dir}-01-01`);
  };

  const [weekStart, weekEnd] = weekRange(anchor);
  const year = Number(anchor.slice(0, 4));

  const eventsOn = useCallback(
    (day: string) => (events || []).filter((e) => e.date === day),
    [events]
  );
  const tasksOn = useCallback(
    (day: string) => tasks.filter((t) => t.dueDate === day),
    [tasks]
  );

  const rangeLabel =
    view === "week"
      ? `${formatDate(weekStart, { short: true })} – ${formatDate(weekEnd, { short: true })}`
      : view === "month"
        ? `${monthName(Number(anchor.slice(5, 7)))} ${anchor.slice(0, 4)}`
        : `${year}`;

  if (events === null) return <PageLoader label="Loading calendar…" />;

  return (
    <div className="space-y-5">
      {node}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Calendar</h1>
          <p className="text-[13px] text-[var(--muted)]">Events, tasks and workouts — all in one place</p>
        </div>
        <button className="btn btn-primary" onClick={() => setForm(emptyForm(anchor))}>+ New Event</button>
      </div>

      {/* toolbar */}
      <div className="card flex flex-wrap items-center gap-3 p-3">
        <div className="flex rounded-xl bg-[var(--card-2)] p-1">
          {(["week", "month", "year"] as View[]).map((v) => (
            <button
              key={v}
              onClick={() => setView(v)}
              className={cn(
                "rounded-lg px-3.5 py-1.5 text-[12.5px] font-medium capitalize transition",
                view === v ? "bg-[var(--card)] text-[var(--ink)] shadow-sm" : "text-[var(--muted)] hover:text-[var(--ink)]"
              )}
            >
              {v}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1.5">
          <button className="btn btn-ghost px-2 py-1.5" onClick={() => step(-1)}>‹</button>
          <span className="min-w-[160px] text-center text-[13.5px] font-semibold">{rangeLabel}</span>
          <button className="btn btn-ghost px-2 py-1.5" onClick={() => step(1)}>›</button>
          <button className="btn btn-ghost py-1.5" onClick={() => setAnchor(today)}>Today</button>
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-2.5 text-[11px] text-[var(--muted)]">
          {COLORS.map((c) => (
            <span key={c} className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: `var(--${c}-deep)` }} />
              {c}
            </span>
          ))}
        </div>
      </div>

      {/* ─────────── MONTH ─────────── */}
      {view === "month" && (
        <MonthView
          anchor={anchor}
          eventsOn={eventsOn}
          tasksOn={tasksOn}
          today={today}
          onAddDay={(d) => setForm(emptyForm(d))}
          onOpenEvent={(e) => setForm({ id: e.id, title: e.title, date: e.date, startTime: e.startTime || "", endTime: e.endTime || "", type: e.type, color: e.color, reminder: e.reminder, notes: e.notes || "" })}
          onToggleTask={toggleTask}
          dragId={dragId}
          setDragId={setDragId}
          onDropEvent={moveEvent}
          onSelectDay={(d) => setDetail({ date: d })}
        />
      )}

      {/* ─────────── WEEK ─────────── */}
      {view === "week" && (
        <div className="grid gap-3 md:grid-cols-7">
          {eachDay(weekStart, weekEnd).map((day) => {
            const evs = eventsOn(day).sort((a, b) => (a.startTime || "99") < (b.startTime || "99") ? -1 : 1);
            const dayTasks = tasksOn(day);
            const isToday = day === today;
            return (
              <div
                key={day}
                className={cn("card min-h-[220px] p-2.5", isToday && "ring-2 ring-[var(--lavender-deep)]")}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (dragId) {
                    moveEvent(dragId, day);
                    setDragId(null);
                  }
                }}
              >
                <p className={cn("mb-2 text-center text-[12px] font-semibold", isToday ? "text-[var(--lavender-deep)]" : "text-[var(--muted)]")}>
                  {formatDate(day, { short: true })} {isToday && "•"}
                </p>
                <div className="space-y-1.5">
                  {evs.map((e) => (
                    <div
                      key={e.id}
                      draggable
                      onDragStart={() => setDragId(e.id)}
                      onDragEnd={() => setDragId(null)}
                      onClick={() => setForm({ id: e.id, title: e.title, date: e.date, startTime: e.startTime || "", endTime: e.endTime || "", type: e.type, color: e.color, reminder: e.reminder, notes: e.notes || "" })}
                      className={cn("cursor-pointer rounded-lg px-2 py-1.5 text-[11px] font-medium transition hover:brightness-95", dragId === e.id && "opacity-50")}
                      style={{ background: COLOR_VAR[e.color]?.bg || "var(--lavender)", color: COLOR_VAR[e.color]?.deep || "var(--lavender-deep)" }}
                    >
                      <span className="block truncate">{e.startTime ? `${e.startTime} ` : ""}{e.title}</span>
                    </div>
                  ))}
                  {dayTasks.map((t) => (
                    <div key={t.id} className="flex items-center gap-1.5 rounded-lg border border-[var(--line)] bg-[var(--card-2)] px-2 py-1.5">
                      <Check checked={t.status === "completed"} onChange={() => toggleTask(t)} size={14} />
                      <span className={cn("truncate text-[11px]", t.status === "completed" && "line-through opacity-60")}>{t.title}</span>
                    </div>
                  ))}
                  {evs.length === 0 && dayTasks.length === 0 && (
                    <p className="py-4 text-center text-[10px] text-[var(--muted)]">—</p>
                  )}
                </div>
                <button
                  className="mt-2 w-full rounded-lg py-1 text-[11px] text-[var(--muted)] transition hover:bg-[var(--lavender)] hover:text-[var(--lavender-deep)]"
                  onClick={() => setForm(emptyForm(day))}
                >
                  + Add
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* ─────────── YEAR ─────────── */}
      {view === "year" && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 12 }, (_, m) => {
            const monthStr = `${year}-${pad(m + 1)}`;
            const monthEvents = (events || []).filter((e) => e.date.startsWith(monthStr));
            const monthTasks = tasks.filter((t) => t.dueDate?.startsWith(monthStr));
            const dim = new Date(year, m + 1, 0).getDate();
            const firstOffset = (new Date(year, m, 1).getDay() + 6) % 7;
            return (
              <button
                key={m}
                className="card p-4 text-left transition hover:border-[var(--lavender-deep)]"
                onClick={() => { setView("month"); setAnchor(`${monthStr}-01`); }}
              >
                <div className="mb-2 flex items-center justify-between">
                  <p className="text-[13.5px] font-semibold">{monthName(m + 1)}</p>
                  <span className="text-[10.5px] text-[var(--muted)]">{monthEvents.length} ev · {monthTasks.length} tasks</span>
                </div>
                <div className="grid grid-cols-7 gap-0.5">
                  {Array.from({ length: firstOffset }, (_, i) => <span key={`x${i}`} />)}
                  {Array.from({ length: dim }, (_, d) => {
                    const day = `${monthStr}-${pad(d + 1)}`;
                    const hasEv = eventsOn(day).length > 0;
                    const hasTask = tasksOn(day).length > 0;
                    const isToday = day === today;
                    return (
                      <span
                        key={day}
                        className={cn(
                          "flex h-6 w-full items-center justify-center rounded text-[9.5px]",
                          isToday ? "bg-[var(--lavender-deep)] font-bold text-white" : "text-[var(--muted)]",
                          hasEv && !isToday && "bg-[var(--pink)] text-[var(--pink-deep)] font-semibold",
                          hasTask && !hasEv && !isToday && "bg-[var(--blue)] text-[var(--blue-deep)] font-semibold"
                        )}
                      >
                        {d + 1}
                      </span>
                    );
                  })}
                </div>
                <div className="mt-2.5 min-h-[34px] space-y-0.5">
                  {monthEvents.slice(0, 2).map((e) => (
                    <p key={e.id} className="truncate text-[10px] text-[var(--ink)]">• {e.title}</p>
                  ))}
                  {monthTasks.slice(0, 1).map((t) => (
                    <p key={t.id} className="truncate text-[10px] text-[var(--muted)]">✓ {t.title}</p>
                  ))}
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* day detail */}
      <Modal open={!!detail} onClose={() => setDetail(null)} title={detail ? formatDate(detail.date, { weekday: true }) : ""}>
        {detail && (
          <div className="space-y-3">
            {eventsOn(detail.date).length === 0 && tasksOn(detail.date).length === 0 ? (
              <p className="py-4 text-center text-sm text-[var(--muted)]">Nothing scheduled for this day.</p>
            ) : (
              <>
                {eventsOn(detail.date).map((e) => (
                  <div key={e.id} className="flex items-center justify-between rounded-xl bg-[var(--card-2)] px-3.5 py-3">
                    <div>
                      <p className="text-[13.5px] font-medium">{e.title}</p>
                      <p className="text-[11px] text-[var(--muted)]">
                        {e.startTime || "All day"}{e.endTime ? ` – ${e.endTime}` : ""} · {e.type}
                        {e.reminder !== "none" && ` · reminder ${e.reminder}`}
                      </p>
                    </div>
                    <div className="flex gap-1">
                      <button className="btn btn-ghost py-1" onClick={() => setForm({ id: e.id, title: e.title, date: e.date, startTime: e.startTime || "", endTime: e.endTime || "", type: e.type, color: e.color, reminder: e.reminder, notes: e.notes || "" })}>Edit</button>
                      <button className="btn btn-danger py-1" onClick={() => removeEvent(e)}>Delete</button>
                    </div>
                  </div>
                ))}
                {tasksOn(detail.date).map((t) => (
                  <div key={t.id} className="flex items-center gap-3 rounded-xl border border-[var(--line)] px-3.5 py-3">
                    <Check checked={t.status === "completed"} onChange={() => toggleTask(t)} />
                    <div className="min-w-0 flex-1">
                      <p className={cn("truncate text-[13.5px] font-medium", t.status === "completed" && "line-through opacity-60")}>{t.title}</p>
                      <p className="text-[11px] text-[var(--muted)]">{t.category}</p>
                    </div>
                  </div>
                ))}
              </>
            )}
            <button className="btn btn-soft w-full" onClick={() => setForm(emptyForm(detail.date))}>
              + Add event on this day
            </button>
          </div>
        )}
      </Modal>

      {/* event editor */}
      <Modal open={!!form} onClose={() => setForm(null)} title={form?.id ? "Edit event" : "New event"}>
        {form && (
          <div className="space-y-4">
            <Field label="Title *">
              <Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g. College fest" autoFocus />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Date">
                <Input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
              </Field>
              <Field label="Type">
                <Select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
                  {EVENT_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                </Select>
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Start time">
                <Input type="time" value={form.startTime} onChange={(e) => setForm({ ...form, startTime: e.target.value })} />
              </Field>
              <Field label="End time">
                <Input type="time" value={form.endTime} onChange={(e) => setForm({ ...form, endTime: e.target.value })} />
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Color">
                <div className="flex gap-2 pt-1">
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
              <Field label="Reminder">
                <Select value={form.reminder} onChange={(e) => setForm({ ...form, reminder: e.target.value })}>
                  {REMINDERS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </Select>
              </Field>
            </div>
            <Field label="Notes">
              <Textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Optional notes…" />
            </Field>
            <div className="flex justify-between gap-2 pt-1">
              {form.id ? (
                <button className="btn btn-danger" onClick={() => removeEvent({ ...(form as any), userId: "" } as CalendarEvent)}>Delete</button>
              ) : <span />}
              <div className="flex gap-2">
                <button className="btn btn-ghost" onClick={() => setForm(null)}>Cancel</button>
                <button className="btn btn-primary" onClick={() => void saveForm()} disabled={busy}>
                  {busy ? "Saving…" : form.id ? "Save changes" : "Add event"}
                </button>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

/* ───────────── month view ───────────── */

function MonthView({
  anchor,
  eventsOn,
  tasksOn,
  today,
  onAddDay,
  onOpenEvent,
  onToggleTask,
  dragId,
  setDragId,
  onDropEvent,
  onSelectDay,
}: {
  anchor: string;
  eventsOn: (d: string) => CalendarEvent[];
  tasksOn: (d: string) => Task[];
  today: string;
  onAddDay: (d: string) => void;
  onOpenEvent: (e: CalendarEvent) => void;
  onToggleTask: (t: Task) => void;
  dragId: string | null;
  setDragId: (v: string | null) => void;
  onDropEvent: (id: string, date: string) => void;
  onSelectDay: (d: string) => void;
}) {
  const y = Number(anchor.slice(0, 4));
  const m = Number(anchor.slice(5, 7));
  const first = new Date(y, m - 1, 1);
  const dim = new Date(y, m, 0).getDate();
  const offset = (first.getDay() + 6) % 7;
  const cells: Array<string | null> = [
    ...Array(offset).fill(null),
    ...Array.from({ length: dim }, (_, i) => `${anchor.slice(0, 7)}-${pad(i + 1)}`),
  ];

  return (
    <div>
      <div className="mb-2 grid grid-cols-7 gap-2 text-center text-[11.5px] font-semibold text-[var(--muted)]">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => <span key={d}>{d}</span>)}
      </div>
      <div className="grid grid-cols-7 gap-2">
        {cells.map((day, i) => {
          if (!day) return <div key={`e${i}`} className="min-h-[110px]" />;
          const evs = eventsOn(day).sort((a, b) => (a.startTime || "99") < (b.startTime || "99") ? -1 : 1);
          const dayTasks = tasksOn(day);
          const isToday = day === today;
          return (
            <div
              key={day}
              className={cn(
                "group min-h-[110px] cursor-pointer rounded-xl border p-1.5 transition",
                isToday ? "border-[var(--lavender-deep)] bg-[var(--lavender)]" : "border-[var(--line)] bg-[var(--card-2)] hover:border-[var(--lavender)]"
              )}
              onClick={() => onSelectDay(day)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.stopPropagation();
                if (dragId) {
                  onDropEvent(dragId, day);
                  setDragId(null);
                }
              }}
            >
              <div className="mb-1 flex items-center justify-between">
                <span className={cn("text-[11.5px] font-semibold", isToday && "text-[var(--lavender-deep)]")}>{Number(day.slice(8))}</span>
                <button
                  className="rounded p-0.5 text-[var(--muted)] opacity-0 transition hover:bg-[var(--card)] hover:text-[var(--ink)] group-hover:opacity-100"
                  onClick={(e) => {
                    e.stopPropagation();
                    onAddDay(day);
                  }}
                  aria-label="Add event"
                >
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg>
                </button>
              </div>
              <div className="space-y-1">
                {evs.slice(0, 2).map((e) => (
                  <div
                    key={e.id}
                    draggable
                    onDragStart={(ev) => {
                      ev.stopPropagation();
                      setDragId(e.id);
                    }}
                    onDragEnd={() => setDragId(null)}
                    onClick={(ev) => {
                      ev.stopPropagation();
                      onOpenEvent(e);
                    }}
                    className={cn("truncate rounded-md px-1.5 py-0.5 text-[9.5px] font-semibold transition hover:brightness-95", dragId === e.id && "opacity-40")}
                    style={{ background: COLOR_VAR[e.color]?.bg || "var(--lavender)", color: COLOR_VAR[e.color]?.deep || "var(--lavender-deep)" }}
                    title={`${e.title}${e.startTime ? ` @ ${e.startTime}` : ""}`}
                  >
                    {e.startTime ? `${e.startTime} ` : ""}{e.title}
                  </div>
                ))}
                {evs.length > 2 && <p className="px-1 text-[9px] text-[var(--muted)]">+{evs.length - 2} events</p>}
                {dayTasks.slice(0, 2).map((t) => (
                  <div
                    key={t.id}
                    className="flex items-center gap-1"
                    onClick={(ev) => ev.stopPropagation()}
                  >
                    <Check checked={t.status === "completed"} onChange={() => onToggleTask(t)} size={12} />
                    <span className={cn("truncate text-[9.5px]", t.status === "completed" ? "text-[var(--muted)] line-through" : "text-[var(--ink)]")}>
                      {t.title}
                    </span>
                  </div>
                ))}
                {dayTasks.length > 2 && <p className="px-1 text-[9px] text-[var(--muted)]">+{dayTasks.length - 2} tasks</p>}
              </div>
            </div>
          );
        })}
      </div>
      <p className="mt-3 text-center text-[11px] text-[var(--muted)]">
        Drag events between days to reschedule · click a day for details · click + to add
      </p>
    </div>
  );
}
