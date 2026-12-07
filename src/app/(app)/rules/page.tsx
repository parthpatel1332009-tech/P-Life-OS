"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import type { Rule, RuleLog } from "@/lib/db/schema";
import { api, addDays, cn, formatDate, monthRange, pct, todayStr, weekRange } from "@/lib/client";
import { Check, EmptyState, Field, Input, Modal, PageLoader, ProgressBar, toast, useConfirm } from "@/components/ui";

const pad = (n: number) => String(n).padStart(2, "0");
const key = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export default function RulesPage() {
  const [rules, setRules] = useState<Rule[] | null>(null);
  const [logs, setLogs] = useState<RuleLog[]>([]);
  const [date, setDate] = useState(todayStr());
  const [text, setText] = useState("");
  const [editing, setEditing] = useState<{ id: string; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const { confirm, node } = useConfirm();
  const today = todayStr();

  const load = useCallback(async () => {
    try {
      const [r, l] = await Promise.all([
        api<{ items: Rule[] }>("/api/r/rules"),
        api<{ items: RuleLog[] }>(`/api/r/rule-logs?from=${key(addDays(todayStr(), -400))}&to=${todayStr()}`),
      ]);
      setRules(r.items);
      setLogs(l.items);
    } catch (e: any) {
      toast(e.message || "Failed to load rules", "error");
      setRules([]);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const logSet = useMemo(() => new Set(logs.map((l) => `${l.ruleId}|${l.date}`)), [logs]);
  const activeRules = (rules || []).filter((r) => r.active);

  const toggle = async (rule: Rule, done: boolean) => {
    setLogs((prev) => {
      const has = prev.some((l) => l.ruleId === rule.id && l.date === date);
      if (done && !has) return [...prev, { id: `tmp-${rule.id}`, ruleId: rule.id, date, userId: "", followedAt: new Date() } as RuleLog];
      if (!done && has) return prev.filter((l) => !(l.ruleId === rule.id && l.date === date));
      return prev;
    });
    try {
      await api("/api/toggle", { method: "POST", body: { kind: "rule", id: rule.id, date, done } });
    } catch (e: any) {
      toast(e.message || "Could not save", "error");
      void load();
    }
  };

  const addRule = async () => {
    if (!text.trim()) return toast("Write the rule first", "error");
    setBusy(true);
    try {
      await api("/api/r/rules", { method: "POST", body: { text: text.trim() } });
      setText("");
      toast("Rule added");
      await load();
    } catch (e: any) {
      toast(e.message || "Could not add", "error");
    } finally {
      setBusy(false);
    }
  };

  const saveEdit = async () => {
    if (!editing || !editing.text.trim()) return;
    setBusy(true);
    try {
      await api(`/api/r/rules/${editing.id}`, { method: "PATCH", body: { text: editing.text.trim() } });
      toast("Rule updated");
      setEditing(null);
      await load();
    } catch (e: any) {
      toast(e.message || "Could not save", "error");
    } finally {
      setBusy(false);
    }
  };

  const removeRule = (r: Rule) => {
    confirm(`"${r.text}" and its history will be deleted.`, async () => {
      try {
        await api(`/api/r/rules/${r.id}`, { method: "DELETE" });
        toast("Rule deleted");
        await load();
      } catch (e: any) {
        toast(e.message || "Could not delete", "error");
      }
    });
  };

  /* ── stats ── */
  const followedOn = (day: string) => activeRules.filter((r) => logSet.has(`${r.id}|${day}`)).length;
  const dailyPct = pct(followedOn(date), activeRules.length);

  const [ws, we] = weekRange(today);
  const [ms, me] = monthRange(today);
  const rangePct = (start: string, end: string) => {
    let total = 0;
    let done = 0;
    let d = start;
    while (d <= end && d <= today) {
      total += activeRules.length;
      done += followedOn(d);
      d = key(addDays(d, 1));
    }
    return pct(done, total);
  };
  const weeklyPct = rangePct(ws, we);
  const monthlyPct = rangePct(ms, me);

  if (rules === null) return <PageLoader label="Loading your rules…" />;

  return (
    <div className="space-y-5">
      {node}

      {/* commitment banner */}
      <div className="card overflow-hidden p-0">
        <div className="bg-[var(--lavender)] px-6 py-7 text-center">
          <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-[var(--lavender-deep)]">Personal commitment</p>
          <h1 className="mt-2 text-xl font-extrabold tracking-[0.06em] text-[var(--ink)] sm:text-2xl">
            MY RULES. MY DISCIPLINE. MY FUTURE.
          </h1>
          <p className="mx-auto mt-2 max-w-lg text-[12.5px] text-[var(--muted)]">
            I write my own rules and I follow them every day. Check each rule you kept — your consistency is your proof.
          </p>
        </div>
        <div className="grid grid-cols-3 divide-x divide-[var(--line)]">
          <div className="p-4 text-center">
            <p className="text-xl font-semibold">{dailyPct}%</p>
            <p className="text-[11px] text-[var(--muted)]">Daily completion</p>
          </div>
          <div className="p-4 text-center">
            <p className="text-xl font-semibold">{weeklyPct}%</p>
            <p className="text-[11px] text-[var(--muted)]">Weekly consistency</p>
          </div>
          <div className="p-4 text-center">
            <p className="text-xl font-semibold">{monthlyPct}%</p>
            <p className="text-[11px] text-[var(--muted)]">Monthly consistency</p>
          </div>
        </div>
      </div>

      {/* date navigator */}
      <div className="card flex flex-wrap items-center justify-between gap-3 p-3">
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
        <div className="flex items-center gap-3">
          <span className="text-[12.5px] text-[var(--muted)]">
            <b className="text-[var(--ink)]">{followedOn(date)}/{activeRules.length}</b> rules followed
          </span>
          <div className="w-36"><ProgressBar value={dailyPct} color="lavender" height={7} /></div>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-[1.6fr_1fr]">
        {/* rules list */}
        <div className="card p-5">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold tracking-tight">
                {date === today ? "Today's rules" : `Rules on ${formatDate(date, { short: true })}`}
              </h2>
              <p className="text-[11.5px] text-[var(--muted)]">{activeRules.length} active rule{activeRules.length === 1 ? "" : "s"}</p>
            </div>
          </div>

          {activeRules.length === 0 ? (
            <EmptyState title="No rules yet" hint="Write your first personal rule — it becomes your daily contract with yourself." />
          ) : (
            <ul className="space-y-2">
              {activeRules.map((r, i) => {
                const done = logSet.has(`${r.id}|${date}`);
                return (
                  <li
                    key={r.id}
                    className={cn(
                      "group flex items-center gap-3 rounded-xl border px-4 py-3.5 transition-all",
                      done ? "border-transparent bg-[var(--sage)]" : "border-[var(--line)] bg-[var(--card-2)] hover:border-[var(--lavender)]"
                    )}
                  >
                    <span
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[12px] font-bold"
                      style={{
                        background: done ? "var(--sage-deep)" : "var(--lavender)",
                        color: done ? "white" : "var(--lavender-deep)",
                      }}
                    >
                      {i + 1}
                    </span>
                    <Check checked={done} onChange={(v) => void toggle(r, v)} />
                    <p className={cn("min-w-0 flex-1 text-[14px] font-medium", done && "line-through opacity-70")}>{r.text}</p>
                    <div className="flex gap-1 opacity-0 transition group-hover:opacity-100 focus-within:opacity-100">
                      <button className="rounded p-1.5 text-[var(--muted)] hover:text-[var(--ink)]" onClick={() => setEditing({ id: r.id, text: r.text })} aria-label="Edit">
                        ✎
                      </button>
                      <button className="rounded p-1.5 text-[var(--muted)] hover:text-[var(--danger)]" onClick={() => removeRule(r)} aria-label="Delete">
                        🗑
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          {/* add rule */}
          <div className="mt-4 flex gap-2">
            <Input
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && void addRule()}
              placeholder="Write a new rule… e.g. No phone after 10 PM"
            />
            <button className="btn btn-primary shrink-0" onClick={() => void addRule()} disabled={busy}>
              {busy ? "…" : "+ Add"}
            </button>
          </div>
        </div>

        {/* consistency panel */}
        <div className="space-y-4">
          <div className="card p-5">
            <h3 className="text-sm font-semibold">Rule consistency</h3>
            <p className="mb-4 text-[11.5px] text-[var(--muted)]">Percentage of rules kept per period</p>
            <div className="space-y-3.5">
              <div>
                <div className="mb-1 flex justify-between text-[12.5px]">
                  <span className="text-[var(--muted)]">Today</span>
                  <b>{dailyPct}%</b>
                </div>
                <ProgressBar value={dailyPct} color="lavender" />
              </div>
              <div>
                <div className="mb-1 flex justify-between text-[12.5px]">
                  <span className="text-[var(--muted)]">This week</span>
                  <b>{weeklyPct}%</b>
                </div>
                <ProgressBar value={weeklyPct} color="blue" />
              </div>
              <div>
                <div className="mb-1 flex justify-between text-[12.5px]">
                  <span className="text-[var(--muted)]">This month</span>
                  <b>{monthlyPct}%</b>
                </div>
                <ProgressBar value={monthlyPct} color="sage" />
              </div>
            </div>
          </div>

          <div className="card p-5">
            <h3 className="text-sm font-semibold">Last 7 days</h3>
            <div className="mt-3 flex justify-between gap-1.5">
              {Array.from({ length: 7 }, (_, i) => {
                const day = key(addDays(today, -(6 - i)));
                const p = pct(followedOn(day), activeRules.length);
                return (
                  <div key={day} className="flex flex-col items-center gap-1.5">
                    <div
                      className="flex h-11 w-11 items-center justify-center rounded-xl text-[10.5px] font-bold"
                      style={{
                        background: p === 100 ? "var(--sage)" : p >= 50 ? "var(--lavender)" : p > 0 ? "var(--beige)" : "var(--card-2)",
                        color: p === 100 ? "var(--sage-deep)" : p >= 50 ? "var(--lavender-deep)" : p > 0 ? "var(--beige-deep)" : "var(--muted)",
                      }}
                      title={`${formatDate(day, { short: true })}: ${p}%`}
                    >
                      {p}%
                    </div>
                    <span className="text-[9.5px] text-[var(--muted)]">{formatDate(day, { short: true }).split(" ")[0]}</span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="card bg-[var(--card-2)] p-5">
            <p className="text-[13px] font-semibold italic leading-relaxed">
              “Discipline is choosing between what you want now and what you want most.”
            </p>
            <p className="mt-2 text-[11px] text-[var(--muted)]">Keep showing up. Your rules build your future.</p>
          </div>
        </div>
      </div>

      {/* edit modal */}
      <Modal open={!!editing} onClose={() => setEditing(null)} title="Edit rule">
        {editing && (
          <div className="space-y-4">
            <Field label="Rule">
              <Input value={editing.text} onChange={(e) => setEditing({ ...editing, text: e.target.value })} autoFocus />
            </Field>
            <div className="flex justify-end gap-2">
              <button className="btn btn-ghost" onClick={() => setEditing(null)}>Cancel</button>
              <button className="btn btn-primary" onClick={() => void saveEdit()} disabled={busy}>{busy ? "Saving…" : "Save"}</button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
