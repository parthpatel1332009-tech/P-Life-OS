"use client";

/* ─────────────────────── API client ─────────────────────── */

export class ApiError extends Error {
  status: number;
  data: Record<string, unknown>;
  constructor(message: string, status: number, data: Record<string, unknown> = {}) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

export async function api<T = any>(
  path: string,
  options: { method?: string; body?: unknown } = {}
): Promise<T> {
  const res = await fetch(path, {
    method: options.method || "GET",
    headers: options.body !== undefined ? { "Content-Type": "application/json" } : undefined,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  if (res.status === 401) {
    // Session expired / app locked → re-render the lock screen.
    window.location.reload();
    throw new ApiError("Locked", 401);
  }
  let data: any = null;
  try {
    data = await res.json();
  } catch {
    /* non-json */
  }
  if (!res.ok) {
    throw new ApiError(data?.error || `Request failed (${res.status})`, res.status, data || {});
  }
  return data as T;
}

/* ─────────────────────── dates ─────────────────────── */

const pad = (n: number) => String(n).padStart(2, "0");

export function todayStr(d: Date = new Date()): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function parseDate(s: string): Date {
  return new Date(`${s}T00:00:00`);
}

export function addDays(s: string | Date, n: number): Date {
  const d = typeof s === "string" ? parseDate(s) : new Date(s);
  return new Date(d.getTime() + n * 86400000);
}

export function weekRange(today: string): [string, string] {
  const d = parseDate(today);
  const dow = (d.getDay() + 6) % 7;
  const start = addDays(d, -dow);
  const end = addDays(start, 6);
  return [todayStr(start), todayStr(end)];
}

export function monthRange(today: string): [string, string] {
  return [`${today.slice(0, 7)}-01`, `${today.slice(0, 7)}-31`];
}

export function monthKey(s: string): string {
  return s.slice(0, 7);
}

export function daysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate();
}

export function eachDay(start: string, end: string): string[] {
  const out: string[] = [];
  let cur = parseDate(start);
  const last = parseDate(end);
  while (cur <= last) {
    out.push(todayStr(cur));
    cur = addDays(cur, 1);
  }
  return out;
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const MONTHS_SHORT = MONTHS.map((m) => m.slice(0, 3));
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const DAYS_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function monthName(m: number, short = false): string {
  return (short ? MONTHS_SHORT : MONTHS)[m - 1];
}

export function formatDate(s: string, opts: { short?: boolean; weekday?: boolean } = {}): string {
  if (!s) return "";
  const d = parseDate(s);
  const base = opts.short
    ? `${MONTHS_SHORT[d.getMonth()]} ${d.getDate()}`
    : `${MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
  return opts.weekday ? `${DAYS[d.getDay()]}, ${base}` : base;
}

export function weekdayName(s: string, short = false): string {
  const d = parseDate(s);
  return short ? DAYS_SHORT[d.getDay()] : DAYS[d.getDay()];
}

export function isToday(s: string): boolean {
  return s === todayStr();
}

export function relDay(s: string): string {
  const t = todayStr();
  if (s === t) return "Today";
  if (s === todayStr(addDays(t, 1))) return "Tomorrow";
  if (s === todayStr(addDays(t, -1))) return "Yesterday";
  return formatDate(s, { short: true });
}

/* ─────────────────────── format ─────────────────────── */

const inr = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
  minimumFractionDigits: 0,
});
const inr2 = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 2,
});

export function formatINR(n: number, decimals = false): string {
  if (!Number.isFinite(n)) n = 0;
  return (decimals ? inr2 : inr).format(n);
}

export function cn(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(" ");
}

export function pct(done: number, total: number): number {
  if (!total) return 0;
  return Math.max(0, Math.min(100, Math.round((done / total) * 100)));
}
