"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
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
  LineChart,
  Line,
  CartesianGrid,
} from "recharts";
import type { Expense, Income, Budget, SavingsGoal } from "@/lib/db/schema";
import { api, cn, formatDate, formatINR, monthKey, monthName, todayStr, addDays, relDay } from "@/lib/client";
import { EmptyState, Field, Input, Modal, PageLoader, ProgressBar, Select, Textarea, toast, useConfirm } from "@/components/ui";

const EXPENSE_CATEGORIES = ["Food", "Transport", "Education", "Shopping", "Entertainment", "Health", "Bills", "Personal", "Other"];
const PAYMENT_METHODS = ["Cash", "UPI", "Card", "Bank Transfer", "Wallet", "Other"];
const PIE_COLORS = ["var(--lavender-deep)", "var(--sage-deep)", "var(--blue-deep)", "var(--pink-deep)", "var(--beige-deep)", "var(--amber)", "var(--danger)", "#8f8f99", "#5f9ea0"];

type Tab = "overview" | "transactions" | "budgets" | "goals" | "reports";
type TxForm = { id?: string; kind: "income" | "expense"; name: string; amount: string; category: string; date: string; paymentMethod: string; description: string };
type BudgetForm = { id?: string; month: string; category: string; amount: string };
type GoalForm = { id?: string; name: string; targetAmount: string; savedAmount: string; deadline: string; color: string };

const pad = (n: number) => String(n).padStart(2, "0");

export default function MoneyPage() {
  const [tab, setTab] = useState<Tab>("overview");
  const [incomes, setIncomes] = useState<Income[] | null>(null);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [goals, setGoals] = useState<SavingsGoal[]>([]);
  const [month, setMonth] = useState(monthKey(todayStr()));
  const [txForm, setTxForm] = useState<TxForm | null>(null);
  const [budgetForm, setBudgetForm] = useState<BudgetForm | null>(null);
  const [goalForm, setGoalForm] = useState<GoalForm | null>(null);
  const [busy, setBusy] = useState(false);
  const { confirm, node } = useConfirm();
  const today = todayStr();

  const load = useCallback(async () => {
    try {
      const yStart = `${todayStr().slice(0, 4)}-01-01`;
      const yEnd = `${todayStr().slice(0, 4)}-12-31`;
      const [i, e, b, g] = await Promise.all([
        api<{ items: Income[] }>(`/api/r/incomes?from=${yStart}&to=${yEnd}`),
        api<{ items: Expense[] }>(`/api/r/expenses?from=${yStart}&to=${yEnd}`),
        api<{ items: Budget[] }>(`/api/r/budgets?from=${yStart.slice(0, 7)}-01&to=${yEnd.slice(0, 7)}-31`),
        api<{ items: SavingsGoal[] }>("/api/r/savings"),
      ]);
      setIncomes(i.items);
      setExpenses(e.items);
      setBudgets(b.items);
      setGoals(g.items);
    } catch (err: any) {
      toast(err.message || "Failed to load money data", "error");
      setIncomes([]);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    const n = p.get("new");
    if (n === "expense") setTxForm({ kind: "expense", name: "", amount: "", category: "Food", date: todayStr(), paymentMethod: "Cash", description: "" });
    if (n === "income") setTxForm({ kind: "income", name: "", amount: "", category: "", date: todayStr(), paymentMethod: "", description: "" });
  }, []);

  /* ── derived ── */
  const mExpenses = useMemo(() => expenses.filter((e) => e.date.startsWith(month)), [expenses, month]);
  const mIncomes = useMemo(() => (incomes || []).filter((i) => i.date.startsWith(month)), [incomes, month]);
  const spent = mExpenses.reduce((s, e) => s + Number(e.amount), 0);
  const income = mIncomes.reduce((s, i) => s + Number(i.amount), 0);
  const overallBudget = budgets.find((b) => b.month === month && b.category === "")?.amount || 0;
  const remaining = overallBudget - spent;
  const totalSaved = goals.reduce((s, g) => s + Number(g.savedAmount), 0);
  const totalTarget = goals.reduce((s, g) => s + Number(g.targetAmount), 0);
  const totalBalance =
    (incomes || []).reduce((s, i) => s + Number(i.amount), 0) - expenses.reduce((s, e) => s + Number(e.amount), 0) + totalSaved;

  const byCategory = useMemo(() => {
    const map: Record<string, number> = {};
    mExpenses.forEach((e) => (map[e.category] = (map[e.category] || 0) + Number(e.amount)));
    return Object.entries(map)
      .map(([name, value]) => ({ name, value: Math.round(value * 100) / 100 }))
      .sort((a, b) => b.value - a.value);
  }, [mExpenses]);

  const monthlySeries = useMemo(() => {
    return Array.from({ length: 6 }, (_, i) => {
      const d = new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1 - (5 - i), 1);
      const mk = `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
      return {
        month: monthName(d.getMonth() + 1, true),
        income: Math.round((incomes || []).filter((x) => x.date.startsWith(mk)).reduce((s, x) => s + Number(x.amount), 0)),
        expense: Math.round(expenses.filter((x) => x.date.startsWith(mk)).reduce((s, x) => s + Number(x.amount), 0)),
      };
    });
  }, [incomes, expenses, month]);

  const dailySeries = useMemo(() => {
    const y = Number(month.slice(0, 4));
    const m = Number(month.slice(5, 7));
    const dim = new Date(y, m, 0).getDate();
    return Array.from({ length: dim }, (_, i) => {
      const day = `${month}-${pad(i + 1)}`;
      return { day: String(i + 1), value: Math.round(mExpenses.filter((e) => e.date === day).reduce((s, e) => s + Number(e.amount), 0)) };
    });
  }, [mExpenses, month]);

  /* ── CRUD ── */
  const saveTx = async () => {
    if (!txForm) return;
    if (!txForm.name.trim()) return toast(txForm.kind === "income" ? "Source is required" : "Expense name is required", "error");
    const amount = Number(txForm.amount);
    if (!Number.isFinite(amount) || amount <= 0) return toast("Enter a valid amount", "error");
    setBusy(true);
    try {
      if (txForm.kind === "income") {
        const body = { source: txForm.name, amount, date: txForm.date, description: txForm.description || null };
        if (txForm.id) await api(`/api/r/incomes/${txForm.id}`, { method: "PATCH", body });
        else await api("/api/r/incomes", { method: "POST", body });
      } else {
        const body = { name: txForm.name, amount, category: txForm.category, date: txForm.date, paymentMethod: txForm.paymentMethod, description: txForm.description || null };
        if (txForm.id) await api(`/api/r/expenses/${txForm.id}`, { method: "PATCH", body });
        else await api("/api/r/expenses", { method: "POST", body });
      }
      toast(txForm.id ? "Transaction updated" : "Transaction added");
      setTxForm(null);
      await load();
    } catch (e: any) {
      toast(e.message || "Could not save", "error");
    } finally {
      setBusy(false);
    }
  };

  const removeTx = (f: TxForm) => {
    confirm("This transaction will be deleted.", async () => {
      try {
        await api(`/api/r/${f.kind === "income" ? "incomes" : "expenses"}/${f.id}`, { method: "DELETE" });
        toast("Deleted");
        setTxForm(null);
        await load();
      } catch (e: any) {
        toast(e.message || "Could not delete", "error");
      }
    });
  };

  const saveBudget = async () => {
    if (!budgetForm) return;
    const amount = Number(budgetForm.amount);
    if (!Number.isFinite(amount) || amount < 0) return toast("Enter a valid amount", "error");
    setBusy(true);
    try {
      await api("/api/r/budgets", { method: "POST", body: { month: budgetForm.month, category: budgetForm.category, amount } });
      toast("Budget saved");
      setBudgetForm(null);
      await load();
    } catch (e: any) {
      toast(e.message || "Could not save", "error");
    } finally {
      setBusy(false);
    }
  };

  const removeBudget = (b: Budget) => {
    confirm(`Delete budget for ${b.category || "overall"} (${b.month})?`, async () => {
      try {
        await api(`/api/r/budgets/${b.id}`, { method: "DELETE" });
        toast("Deleted");
        await load();
      } catch (e: any) {
        toast(e.message || "Could not delete", "error");
      }
    });
  };

  const saveGoal = async () => {
    if (!goalForm) return;
    const target = Number(goalForm.targetAmount);
    const saved = Number(goalForm.savedAmount || 0);
    if (!goalForm.name.trim()) return toast("Goal name is required", "error");
    if (!Number.isFinite(target) || target <= 0) return toast("Enter a target amount", "error");
    setBusy(true);
    try {
      const body = { name: goalForm.name, targetAmount: target, savedAmount: saved, deadline: goalForm.deadline || null, color: goalForm.color };
      if (goalForm.id) await api(`/api/r/savings/${goalForm.id}`, { method: "PATCH", body });
      else await api("/api/r/savings", { method: "POST", body });
      toast(goalForm.id ? "Goal updated" : "Goal created");
      setGoalForm(null);
      await load();
    } catch (e: any) {
      toast(e.message || "Could not save", "error");
    } finally {
      setBusy(false);
    }
  };

  const removeGoal = (g: SavingsGoal) => {
    confirm(`Delete savings goal "${g.name}"?`, async () => {
      try {
        await api(`/api/r/savings/${g.id}`, { method: "DELETE" });
        toast("Deleted");
        setGoalForm(null);
        await load();
      } catch (e: any) {
        toast(e.message || "Could not delete", "error");
      }
    });
  };

  const monthOptions = useMemo(() => {
    const now = new Date();
    return Array.from({ length: 12 }, (_, i) => {
      const d = new Date(now.getFullYear(), now.getMonth() - 5 + i, 1);
      return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
    });
  }, []);

  if (incomes === null) return <PageLoader label="Loading your money…" />;

  const transactions: Array<{ kind: "income" | "expense"; date: string; name: string; amount: number; category: string; method?: string; id: string; description?: string | null }> = [
    ...mIncomes.map((i) => ({ kind: "income" as const, date: i.date, name: i.source, amount: Number(i.amount), category: "Income", id: i.id, description: i.description })),
    ...mExpenses.map((e) => ({ kind: "expense" as const, date: e.date, name: e.name, amount: Number(e.amount), category: e.category, method: e.paymentMethod, id: e.id, description: e.description })),
  ].sort((a, b) => (a.date < b.date ? 1 : -1));

  return (
    <div className="space-y-5">
      {node}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Money Management</h1>
          <p className="text-[13px] text-[var(--muted)]">All amounts in Indian Rupees (₹)</p>
        </div>
        <div className="flex gap-2">
          <button className="btn btn-ghost" onClick={() => setTxForm({ kind: "income", name: "", amount: "", category: "", date: today, paymentMethod: "", description: "" })}>
            + Income
          </button>
          <button className="btn btn-primary" onClick={() => setTxForm({ kind: "expense", name: "", amount: "", category: "Food", date: today, paymentMethod: "Cash", description: "" })}>
            + Expense
          </button>
        </div>
      </div>

      {/* tabs + month */}
      <div className="card flex flex-wrap items-center gap-3 p-3">
        <div className="flex flex-wrap rounded-xl bg-[var(--card-2)] p-1">
          {(["overview", "transactions", "budgets", "goals", "reports"] as Tab[]).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={cn(
                "rounded-lg px-3 py-1.5 text-[12.5px] font-medium capitalize transition",
                tab === t ? "bg-[var(--card)] text-[var(--ink)] shadow-sm" : "text-[var(--muted)] hover:text-[var(--ink)]"
              )}
            >
              {t}
            </button>
          ))}
        </div>
        <div className="ml-auto flex items-center gap-2">
          <button className="btn btn-ghost px-2 py-1.5" onClick={() => { const d = new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 2, 1); setMonth(`${d.getFullYear()}-${pad(d.getMonth() + 1)}`); }}>‹</button>
          <span className="min-w-[130px] text-center text-[13px] font-semibold">
            {monthName(Number(month.slice(5, 7)))} {month.slice(0, 4)}
          </span>
          <button className="btn btn-ghost px-2 py-1.5" onClick={() => { const d = new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 1); setMonth(`${d.getFullYear()}-${pad(d.getMonth() + 1)}`); }}>›</button>
        </div>
      </div>

      {/* ───────── OVERVIEW ───────── */}
      {tab === "overview" && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-5">
            <MoneyCard label="Total balance" value={formatINR(totalBalance)} color="lavender" sub="all time incl. savings" />
            <MoneyCard label="Monthly income" value={formatINR(income)} color="sage" sub={month} />
            <MoneyCard label="Monthly expenses" value={formatINR(spent)} color="pink" sub={month} />
            <MoneyCard label="Total savings" value={formatINR(totalSaved)} color="blue" sub={`of ${formatINR(totalTarget)} targets`} />
            <MoneyCard
              label="Remaining budget"
              value={formatINR(remaining)}
              color={remaining < 0 ? "pink" : "beige"}
              sub={overallBudget > 0 ? `${formatINR(overallBudget)} set` : "no budget set"}
              danger={remaining < 0}
            />
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <div className="card p-5 lg:col-span-2">
              <h3 className="text-sm font-semibold">Income vs Expenses</h3>
              <p className="mb-3 text-[11.5px] text-[var(--muted)]">Last 6 months</p>
              <div className="h-[220px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={monthlySeries} margin={{ top: 5, right: 4, left: -6, bottom: 0 }}>
                    <XAxis dataKey="month" tick={{ fontSize: 11, fill: "var(--muted)" }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 10, fill: "var(--muted)" }} axisLine={false} tickLine={false} width={54} tickFormatter={(v: number) => `₹${v >= 1000 ? `${v / 1000}k` : v}`} />
                    <Tooltip
                      cursor={{ fill: "var(--card-2)" }}
                      contentStyle={{ background: "var(--card)", border: "1px solid var(--line)", borderRadius: 10, fontSize: 12 }}
                      formatter={(v: any, n: any) => [formatINR(v), n === "income" ? "Income" : "Expense"]}
                    />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Bar dataKey="income" fill="var(--sage-deep)" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="expense" fill="var(--pink-deep)" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="card p-5">
              <h3 className="text-sm font-semibold">Spending by category</h3>
              <p className="mb-2 text-[11.5px] text-[var(--muted)]">{month}</p>
              {byCategory.length === 0 ? (
                <p className="py-12 text-center text-xs text-[var(--muted)]">No expenses this month</p>
              ) : (
                <div className="h-[210px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={byCategory} dataKey="value" nameKey="name" innerRadius={44} outerRadius={70} paddingAngle={3} stroke="none">
                        {byCategory.map((_, i) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
                      </Pie>
                      <Legend verticalAlign="bottom" height={26} formatter={(v: string) => <span style={{ fontSize: 10, color: "var(--muted)" }}>{v}</span>} />
                      <Tooltip contentStyle={{ background: "var(--card)", border: "1px solid var(--line)", borderRadius: 10, fontSize: 12 }} formatter={(v: any) => formatINR(v)} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </div>

          {/* budgets quick view */}
          <div className="card p-5">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold">Budget health · {monthName(Number(month.slice(5, 7)))}</h3>
                <p className="text-[11.5px] text-[var(--muted)]">Planned vs actual spending</p>
              </div>
              <button className="btn btn-soft py-1.5" onClick={() => { setTab("budgets"); setBudgetForm({ month, category: "", amount: "" }); }}>
                Manage budgets
              </button>
            </div>
            {budgets.filter((b) => b.month === month).length === 0 ? (
              <p className="py-4 text-center text-xs text-[var(--muted)]">No budgets set for this month yet.</p>
            ) : (
              <div className="space-y-3">
                {budgets
                  .filter((b) => b.month === month)
                  .map((b) => {
                    const actual = b.category ? mExpenses.filter((e) => e.category === b.category).reduce((s, e) => s + Number(e.amount), 0) : spent;
                    const pctUsed = b.amount > 0 ? (actual / b.amount) * 100 : 0;
                    return (
                      <div key={b.id} className="flex items-center gap-3">
                        <span className="w-28 shrink-0 truncate text-[12.5px] font-medium">{b.category || "Overall"}</span>
                        <div className="flex-1">
                          <ProgressBar
                            value={Math.min(100, pctUsed)}
                            color={pctUsed >= 100 ? "pink" : pctUsed >= 80 ? "beige" : "sage"}
                            height={8}
                          />
                        </div>
                        <span className={cn("w-36 shrink-0 text-right text-[11.5px] font-semibold", pctUsed >= 100 && "text-[var(--danger)]", pctUsed >= 80 && pctUsed < 100 && "text-[var(--amber)]")}>
                          {formatINR(actual)} / {formatINR(Number(b.amount))}
                        </span>
                        <button className="text-[var(--muted)] hover:text-[var(--danger)]" onClick={() => removeBudget(b)} aria-label="Delete budget">✕</button>
                      </div>
                    );
                  })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ───────── TRANSACTIONS ───────── */}
      {tab === "transactions" && (
        <div className="card p-5">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold">Transactions · {monthName(Number(month.slice(5, 7)))}</h3>
              <p className="text-[11.5px] text-[var(--muted)]">
                {mIncomes.length} income · {mExpenses.length} expense entries
              </p>
            </div>
            <div className="flex gap-2">
              <button className="btn btn-ghost py-1.5" onClick={() => setTxForm({ kind: "income", name: "", amount: "", category: "", date: today, paymentMethod: "", description: "" })}>+ Income</button>
              <button className="btn btn-soft py-1.5" onClick={() => setTxForm({ kind: "expense", name: "", amount: "", category: "Food", date: today, paymentMethod: "Cash", description: "" })}>+ Expense</button>
            </div>
          </div>
          {transactions.length === 0 ? (
            <EmptyState title="No transactions" hint="Add your first income or expense for this month." />
          ) : (
            <div className="space-y-1.5">
              {transactions.map((t) => (
                <div key={`${t.kind}-${t.id}`} className="group flex items-center gap-3 rounded-xl px-3 py-2.5 transition hover:bg-[var(--card-2)]">
                  <span
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-sm font-bold"
                    style={{
                      background: t.kind === "income" ? "var(--sage)" : "var(--pink)",
                      color: t.kind === "income" ? "var(--sage-deep)" : "var(--pink-deep)",
                    }}
                  >
                    {t.kind === "income" ? "↓" : "↑"}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13.5px] font-medium">{t.name}</p>
                    <p className="text-[11px] text-[var(--muted)]">
                      {t.category}{t.method ? ` · ${t.method}` : ""} · {formatDate(t.date, { short: true })}
                      {t.description ? ` · ${t.description}` : ""}
                    </p>
                  </div>
                  <span className={cn("text-[14px] font-semibold tabular-nums", t.kind === "income" ? "text-[var(--sage-deep)]" : "text-[var(--ink)]")}>
                    {t.kind === "income" ? "+" : "−"}{formatINR(t.amount)}
                  </span>
                  <div className="flex gap-1 opacity-0 transition group-hover:opacity-100">
                    <button
                      className="rounded p-1 text-[var(--muted)] hover:text-[var(--ink)]"
                      onClick={() =>
                        setTxForm(
                          t.kind === "income"
                            ? { id: t.id, kind: "income", name: t.name, amount: String(t.amount), category: "", date: t.date, paymentMethod: "", description: t.description || "" }
                            : {
                                id: t.id,
                                kind: "expense",
                                name: t.name,
                                amount: String(t.amount),
                                category: t.category,
                                date: t.date,
                                paymentMethod: mExpenses.find((e) => e.id === t.id)?.paymentMethod || "Cash",
                                description: t.description || "",
                              }
                        )
                      }
                    >
                      ✎
                    </button>
                    <button
                      className="rounded p-1 text-[var(--muted)] hover:text-[var(--danger)]"
                      onClick={() =>
                        removeTx(
                          t.kind === "income"
                            ? { id: t.id, kind: "income", name: t.name, amount: String(t.amount), category: "", date: t.date, paymentMethod: "", description: "" }
                            : { id: t.id, kind: "expense", name: t.name, amount: String(t.amount), category: t.category, date: t.date, paymentMethod: "Cash", description: "" }
                        )
                      }
                    >
                      🗑
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ───────── BUDGETS ───────── */}
      {tab === "budgets" && (
        <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
          <div className="card p-5">
            <h3 className="text-sm font-semibold">Budgets · {monthName(Number(month.slice(5, 7)))} {month.slice(0, 4)}</h3>
            <p className="mb-4 text-[11.5px] text-[var(--muted)]">Set overall and category-wise monthly budgets</p>
            {budgets.filter((b) => b.month === month).length === 0 ? (
              <EmptyState title="No budgets yet" hint="Create your first budget on the right." />
            ) : (
              <div className="space-y-3.5">
                {budgets.filter((b) => b.month === month).map((b) => {
                  const actual = b.category ? mExpenses.filter((e) => e.category === b.category).reduce((s, e) => s + Number(e.amount), 0) : spent;
                  const pctUsed = Number(b.amount) > 0 ? (actual / Number(b.amount)) * 100 : 0;
                  return (
                    <div key={b.id} className="rounded-xl border border-[var(--line)] bg-[var(--card-2)] p-3.5">
                      <div className="mb-2 flex items-center justify-between">
                        <span className="text-[13px] font-semibold">{b.category || "Overall budget"}</span>
                        <div className="flex items-center gap-2">
                          <span className={cn("text-[12.5px] font-semibold tabular-nums", pctUsed >= 100 ? "text-[var(--danger)]" : pctUsed >= 80 ? "text-[var(--amber)]" : "text-[var(--muted)]")}>
                            {formatINR(actual)} of {formatINR(Number(b.amount))}
                          </span>
                          <button className="text-[var(--muted)] hover:text-[var(--danger)]" onClick={() => removeBudget(b)}>✕</button>
                        </div>
                      </div>
                      <ProgressBar value={Math.min(100, pctUsed)} color={pctUsed >= 100 ? "pink" : pctUsed >= 80 ? "beige" : "sage"} height={8} />
                      <div className="mt-1.5 flex justify-between text-[11px] text-[var(--muted)]">
                        <span>{Math.round(pctUsed)}% used</span>
                        <span>{pctUsed >= 100 ? "Over budget 🚨" : `${formatINR(Math.max(0, Number(b.amount) - actual))} left`}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="card h-fit p-5">
            <h3 className="mb-3 text-sm font-semibold">Set budget</h3>
            <div className="space-y-3">
              <Field label="Month">
                <Select value={budgetForm?.month ?? month} onChange={(e) => setBudgetForm({ ...(budgetForm || { amount: "", category: "" }), month: e.target.value, category: budgetForm?.category ?? "", amount: budgetForm?.amount ?? "" })}>
                  {monthOptions.map((m) => <option key={m} value={m}>{monthName(Number(m.slice(5, 7)))} {m.slice(0, 4)}</option>)}
                </Select>
              </Field>
              <Field label="Category">
                <Select value={budgetForm?.category ?? ""} onChange={(e) => setBudgetForm({ ...(budgetForm || { month, amount: "" }), month: budgetForm?.month ?? month, category: e.target.value, amount: budgetForm?.amount ?? "" })}>
                  <option value="">Overall (all spending)</option>
                  {EXPENSE_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </Select>
              </Field>
              <Field label="Amount (₹)">
                <Input type="number" min="0" value={budgetForm?.amount ?? ""} onChange={(e) => setBudgetForm({ ...(budgetForm || { month, category: "" }), month: budgetForm?.month ?? month, category: budgetForm?.category ?? "", amount: e.target.value })} placeholder="5000" />
              </Field>
              <button className="btn btn-primary w-full" onClick={() => void saveBudget()} disabled={busy}>
                {busy ? "Saving…" : "Save budget"}
              </button>
              <p className="text-[11px] text-[var(--muted)]">Saving the same month + category updates the existing budget.</p>
            </div>
          </div>
        </div>
      )}

      {/* ───────── GOALS ───────── */}
      {tab === "goals" && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button className="btn btn-primary" onClick={() => setGoalForm({ name: "", targetAmount: "", savedAmount: "", deadline: "", color: "sage" })}>
              + New goal
            </button>
          </div>
          {goals.length === 0 ? (
            <div className="card p-5">
              <EmptyState
                title="No savings goals yet"
                hint="Create a goal like 'New laptop' or 'Emergency fund' and track your progress."
                action={<button className="btn btn-primary" onClick={() => setGoalForm({ name: "", targetAmount: "", savedAmount: "", deadline: "", color: "sage" })}>Create goal</button>}
              />
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {goals.map((g) => {
                const p = Number(g.targetAmount) > 0 ? (Number(g.savedAmount) / Number(g.targetAmount)) * 100 : 0;
                return (
                  <div key={g.id} className="card p-5">
                    <div className="flex items-start justify-between">
                      <div className="flex items-center gap-2">
                        <span className="h-3 w-3 rounded-full" style={{ background: `var(--${g.color}-deep)` }} />
                        <h3 className="text-[14px] font-semibold">{g.name}</h3>
                      </div>
                      <div className="flex gap-1">
                        <button
                          className="rounded p-1 text-[var(--muted)] hover:text-[var(--ink)]"
                          onClick={() => setGoalForm({ id: g.id, name: g.name, targetAmount: String(g.targetAmount), savedAmount: String(g.savedAmount), deadline: g.deadline || "", color: g.color })}
                        >
                          ✎
                        </button>
                        <button className="rounded p-1 text-[var(--muted)] hover:text-[var(--danger)]" onClick={() => removeGoal(g)}>🗑</button>
                      </div>
                    </div>
                    <div className="mt-3 flex items-end justify-between">
                      <div>
                        <p className="text-xl font-semibold tabular-nums">{formatINR(Number(g.savedAmount))}</p>
                        <p className="text-[11px] text-[var(--muted)]">of {formatINR(Number(g.targetAmount))}</p>
                      </div>
                      <span className="text-lg font-semibold" style={{ color: `var(--${g.color}-deep)` }}>{Math.min(100, Math.round(p))}%</span>
                    </div>
                    <div className="mt-2.5">
                      <ProgressBar value={Math.min(100, p)} color={g.color} height={8} />
                    </div>
                    <p className="mt-2 text-[11px] text-[var(--muted)]">
                      {formatINR(Math.max(0, Number(g.targetAmount) - Number(g.savedAmount)))} to go
                      {g.deadline ? ` · by ${formatDate(g.deadline, { short: true })}` : ""}
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ───────── REPORTS ───────── */}
      {tab === "reports" && (
        <div className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="card p-5">
              <h3 className="text-sm font-semibold">Daily expenses</h3>
              <p className="mb-3 text-[11.5px] text-[var(--muted)]">{monthName(Number(month.slice(5, 7)))} · per day</p>
              <div className="h-[200px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={dailySeries} margin={{ top: 5, right: 4, left: -6, bottom: 0 }}>
                    <XAxis dataKey="day" tick={{ fontSize: 9.5, fill: "var(--muted)" }} interval={3} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 10, fill: "var(--muted)" }} axisLine={false} tickLine={false} width={50} tickFormatter={(v: number) => `₹${v >= 1000 ? `${v / 1000}k` : v}`} />
                    <Tooltip cursor={{ fill: "var(--card-2)" }} contentStyle={{ background: "var(--card)", border: "1px solid var(--line)", borderRadius: 10, fontSize: 12 }} formatter={(v: any) => formatINR(v)} />
                    <Bar dataKey="value" fill="var(--blue-deep)" radius={[3, 3, 2, 2]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="card p-5">
              <h3 className="text-sm font-semibold">Income vs expenses trend</h3>
              <p className="mb-3 text-[11.5px] text-[var(--muted)]">6-month cash flow</p>
              <div className="h-[200px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={monthlySeries} margin={{ top: 5, right: 4, left: -6, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" />
                    <XAxis dataKey="month" tick={{ fontSize: 11, fill: "var(--muted)" }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 10, fill: "var(--muted)" }} axisLine={false} tickLine={false} width={54} tickFormatter={(v: number) => `₹${v >= 1000 ? `${v / 1000}k` : v}`} />
                    <Tooltip contentStyle={{ background: "var(--card)", border: "1px solid var(--line)", borderRadius: 10, fontSize: 12 }} formatter={(v: any, n: any) => [formatINR(v), n === "income" ? "Income" : "Expense"]} />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Line type="monotone" dataKey="income" stroke="var(--sage-deep)" strokeWidth={2.5} dot={{ r: 3 }} />
                    <Line type="monotone" dataKey="expense" stroke="var(--pink-deep)" strokeWidth={2.5} dot={{ r: 3 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <div className="card p-5">
              <h3 className="text-sm font-semibold">Yearly summary</h3>
              <div className="mt-3 space-y-2 text-[13px]">
                {[
                  ["Total income (YTD)", formatINR((incomes || []).reduce((s, i) => s + Number(i.amount), 0)), "sage"],
                  ["Total expenses (YTD)", formatINR(expenses.reduce((s, e) => s + Number(e.amount), 0)), "pink"],
                  ["Net balance", formatINR((incomes || []).reduce((s, i) => s + Number(i.amount), 0) - expenses.reduce((s, e) => s + Number(e.amount), 0)), "lavender"],
                  ["Savings goals", formatINR(totalSaved), "blue"],
                ].map(([label, value, color]) => (
                  <div key={String(label)} className="flex items-center justify-between rounded-lg bg-[var(--card-2)] px-3 py-2.5">
                    <span className="text-[var(--muted)]">{label}</span>
                    <b style={{ color: `var(--${color}-deep)` }}>{value}</b>
                  </div>
                ))}
              </div>
            </div>
            <div className="card p-5">
              <h3 className="text-sm font-semibold">Savings progress</h3>
              <div className="mt-4 flex flex-col items-center">
                <div className="relative">
                  <svg width="120" height="120" className="-rotate-90">
                    <circle cx="60" cy="60" r="50" fill="none" stroke="var(--card-2)" strokeWidth="11" />
                    <circle
                      cx="60" cy="60" r="50" fill="none" stroke="var(--sage-deep)" strokeWidth="11" strokeLinecap="round"
                      strokeDasharray={2 * Math.PI * 50}
                      strokeDashoffset={2 * Math.PI * 50 * (1 - Math.min(1, totalTarget > 0 ? totalSaved / totalTarget : 0))}
                    />
                  </svg>
                  <span className="absolute inset-0 flex items-center justify-center text-xl font-semibold">
                    {totalTarget > 0 ? Math.round((totalSaved / totalTarget) * 100) : 0}%
                  </span>
                </div>
                <p className="mt-3 text-[13px] font-semibold">{formatINR(totalSaved)}</p>
                <p className="text-[11px] text-[var(--muted)]">of {formatINR(totalTarget)} across {goals.length} goal{goals.length === 1 ? "" : "s"}</p>
              </div>
            </div>
            <div className="card p-5">
              <h3 className="text-sm font-semibold">Top categories · {monthName(Number(month.slice(5, 7)))}</h3>
              <div className="mt-3 space-y-2">
                {byCategory.slice(0, 6).map((c, i) => (
                  <div key={c.name} className="flex items-center gap-2.5">
                    <span className="h-7 w-7 shrink-0 rounded-lg text-center text-[11px] font-bold leading-7" style={{ background: PIE_COLORS[i % PIE_COLORS.length], color: "white" }}>
                      {i + 1}
                    </span>
                    <div className="flex-1">
                      <div className="flex justify-between text-[12px]">
                        <span className="font-medium">{c.name}</span>
                        <span className="tabular-nums text-[var(--muted)]">{formatINR(c.value)}</span>
                      </div>
                      <div className="mt-1">
                        <ProgressBar value={byCategory[0] ? (c.value / byCategory[0].value) * 100 : 0} color={["lavender", "sage", "blue", "pink", "beige"][i % 5]} height={5} />
                      </div>
                    </div>
                  </div>
                ))}
                {byCategory.length === 0 && <p className="py-6 text-center text-xs text-[var(--muted)]">No data for this month</p>}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ───────── modals ───────── */}
      <Modal open={!!txForm} onClose={() => setTxForm(null)} title={txForm ? (txForm.id ? "Edit" : "Add") + (txForm.kind === "income" ? " income" : " expense") : ""}>
        {txForm && (
          <div className="space-y-4">
            <div className="flex rounded-xl bg-[var(--card-2)] p-1">
              {(["income", "expense"] as const).map((k) => (
                <button
                  key={k}
                  onClick={() => setTxForm({ ...txForm, kind: k, category: k === "expense" ? txForm.category || "Food" : "" })}
                  className={cn("flex-1 rounded-lg px-3 py-2 text-[13px] font-medium capitalize transition", txForm.kind === k ? "bg-[var(--card)] shadow-sm" : "text-[var(--muted)]")}
                >
                  {k}
                </button>
              ))}
            </div>
            <Field label={txForm.kind === "income" ? "Income source *" : "Expense name *"}>
              <Input value={txForm.name} onChange={(e) => setTxForm({ ...txForm, name: e.target.value })} placeholder={txForm.kind === "income" ? "e.g. Pocket money" : "e.g. College lunch"} autoFocus />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Amount (₹) *">
                <Input type="number" min="0" step="0.01" value={txForm.amount} onChange={(e) => setTxForm({ ...txForm, amount: e.target.value })} placeholder="500" />
              </Field>
              <Field label="Date">
                <Input type="date" value={txForm.date} onChange={(e) => setTxForm({ ...txForm, date: e.target.value })} />
              </Field>
            </div>
            {txForm.kind === "expense" ? (
              <div className="grid grid-cols-2 gap-3">
                <Field label="Category">
                  <Select value={txForm.category} onChange={(e) => setTxForm({ ...txForm, category: e.target.value })}>
                    {EXPENSE_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
                  </Select>
                </Field>
                <Field label="Payment method">
                  <Select value={txForm.paymentMethod} onChange={(e) => setTxForm({ ...txForm, paymentMethod: e.target.value })}>
                    {PAYMENT_METHODS.map((m) => <option key={m}>{m}</option>)}
                  </Select>
                </Field>
              </div>
            ) : null}
            <Field label="Description">
              <Textarea value={txForm.description} onChange={(e) => setTxForm({ ...txForm, description: e.target.value })} placeholder="Optional note…" />
            </Field>
            <div className="flex justify-between gap-2">
              {txForm.id ? <button className="btn btn-danger" onClick={() => removeTx(txForm)}>Delete</button> : <span />}
              <div className="flex gap-2">
                <button className="btn btn-ghost" onClick={() => setTxForm(null)}>Cancel</button>
                <button className="btn btn-primary" onClick={() => void saveTx()} disabled={busy}>{busy ? "Saving…" : "Save"}</button>
              </div>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={!!goalForm} onClose={() => setGoalForm(null)} title={goalForm?.id ? "Edit goal" : "New savings goal"}>
        {goalForm && (
          <div className="space-y-4">
            <Field label="Goal name *">
              <Input value={goalForm.name} onChange={(e) => setGoalForm({ ...goalForm, name: e.target.value })} placeholder="e.g. New laptop" autoFocus />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Target amount (₹) *">
                <Input type="number" min="0" value={goalForm.targetAmount} onChange={(e) => setGoalForm({ ...goalForm, targetAmount: e.target.value })} placeholder="50000" />
              </Field>
              <Field label="Saved so far (₹)">
                <Input type="number" min="0" value={goalForm.savedAmount} onChange={(e) => setGoalForm({ ...goalForm, savedAmount: e.target.value })} placeholder="10000" />
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Deadline (optional)">
                <Input type="date" value={goalForm.deadline} onChange={(e) => setGoalForm({ ...goalForm, deadline: e.target.value })} />
              </Field>
              <Field label="Color">
                <div className="flex gap-2 pt-1">
                  {["lavender", "pink", "sage", "blue", "beige"].map((c) => (
                    <button key={c} type="button" onClick={() => setGoalForm({ ...goalForm, color: c })} className="h-8 w-8 rounded-full border-2" style={{ background: `var(--${c})`, borderColor: goalForm.color === c ? `var(--${c}-deep)` : "transparent" }} aria-label={c} />
                  ))}
                </div>
              </Field>
            </div>
            <div className="flex justify-between gap-2">
              {goalForm.id ? <button className="btn btn-danger" onClick={() => { const g = goals.find((x) => x.id === goalForm.id); if (g) removeGoal(g); }}>Delete</button> : <span />}
              <div className="flex gap-2">
                <button className="btn btn-ghost" onClick={() => setGoalForm(null)}>Cancel</button>
                <button className="btn btn-primary" onClick={() => void saveGoal()} disabled={busy}>{busy ? "Saving…" : "Save goal"}</button>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

function MoneyCard({ label, value, sub, color, danger }: { label: string; value: string; sub: string; color: string; danger?: boolean }) {
  return (
    <div className="card p-4">
      <div className="flex items-center gap-2">
        <span className="h-2.5 w-2.5 rounded-full" style={{ background: `var(--${color}-deep)` }} />
        <p className="text-[11.5px] font-medium text-[var(--muted)]">{label}</p>
      </div>
      <p className={cn("mt-1.5 text-xl font-semibold tabular-nums tracking-tight", danger && "text-[var(--danger)]")}>{value}</p>
      <p className="mt-0.5 text-[10.5px] text-[var(--muted)]">{sub}</p>
    </div>
  );
}
