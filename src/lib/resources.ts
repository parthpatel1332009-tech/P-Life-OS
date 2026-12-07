import { desc, eq, asc, and, gte, lte, type SQL } from "drizzle-orm";
import { getDb, schema, type Db } from "./db";

/* ─────────────────────── field validation DSL ─────────────────────── */

type FieldDef =
  | { type: "string"; required?: boolean; max?: number; default?: string; nullable?: boolean }
  | { type: "text"; required?: boolean; max?: number; default?: string; nullable?: boolean }
  | { type: "int"; required?: boolean; min?: number; max?: number; default?: number; nullable?: boolean }
  | { type: "number"; required?: boolean; min?: number; max?: number; default?: number; nullable?: boolean }
  | { type: "date"; required?: boolean; nullable?: boolean }
  | { type: "time"; required?: boolean; nullable?: boolean }
  | { type: "enum"; values: readonly string[]; required?: boolean; default?: string }
  | { type: "bool"; default?: boolean }
  | { type: "json"; nullable?: boolean };

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^\d{2}:\d{2}(:\d{2})?$/;

function coerce(field: FieldDef, value: unknown, key: string): { value?: unknown; error?: string } {
  if (value === undefined || value === null || value === "") {
    // JSON columns: omit the key entirely so the database DEFAULT applies
    // (never send NULL into a NOT NULL jsonb column with a default).
    if (field.type === "json") return { value: undefined };
    if (field.type === "bool") return { value: field.default ?? false };
    if ("nullable" in field && field.nullable) return { value: null };
    if ("default" in field && field.default !== undefined) return { value: field.default };
    if ("required" in field && field.required) return { error: `${key} is required` };
    return { value: null };
  }
  switch (field.type) {
    case "string":
    case "text": {
      const s = String(value).trim();
      const max = field.max ?? (field.type === "string" ? 200 : 20000);
      if (s.length > max) return { error: `${key} must be at most ${max} characters` };
      return { value: s };
    }
    case "int": {
      const n = typeof value === "number" ? value : Number(value);
      if (!Number.isFinite(n)) return { error: `${key} must be a number` };
      const i = Math.round(n);
      if (field.min !== undefined && i < field.min) return { error: `${key} must be ≥ ${field.min}` };
      if (field.max !== undefined && i > field.max) return { error: `${key} must be ≤ ${field.max}` };
      return { value: i };
    }
    case "number": {
      const n = typeof value === "number" ? value : Number(value);
      if (!Number.isFinite(n)) return { error: `${key} must be a number` };
      if (field.min !== undefined && n < field.min) return { error: `${key} must be ≥ ${field.min}` };
      if (field.max !== undefined && n > field.max) return { error: `${key} must be ≤ ${field.max}` };
      return { value: Math.round(n * 100) / 100 };
    }
    case "date": {
      const s = String(value);
      if (!DATE_RE.test(s)) return { error: `${key} must be a valid date (YYYY-MM-DD)` };
      return { value: s };
    }
    case "time": {
      const s = String(value);
      if (!TIME_RE.test(s)) return { error: `${key} must be a valid time (HH:MM)` };
      return { value: s.slice(0, 5) };
    }
    case "enum": {
      const s = String(value);
      if (!field.values.includes(s)) return { error: `${key} must be one of: ${field.values.join(", ")}` };
      return { value: s };
    }
    case "bool":
      return { value: value === true || value === "true" || value === 1 };
    case "json":
      if (typeof value === "string") {
        try {
          return { value: JSON.parse(value) };
        } catch {
          return { error: `${key} must be valid JSON` };
        }
      }
      return { value };
  }
}

function validate(
  fields: Record<string, FieldDef>,
  body: Record<string, unknown>,
  mode: "create" | "update"
): { values: Record<string, unknown>; error?: string } {
  const values: Record<string, unknown> = {};
  for (const [key, field] of Object.entries(fields)) {
    const present = key in body && body[key] !== undefined;
    if (mode === "update") {
      if (!present) continue;
      const { value, error } = coerce(field, body[key], key);
      if (error) return { values, error };
      if (value !== undefined) values[key] = value;
    } else {
      const { value, error } = coerce(field, present ? body[key] : undefined, key);
      if (error) return { values, error };
      if (value !== undefined) values[key] = value;
    }
  }
  return { values };
}

/* ─────────────────────── resource definitions ─────────────────────── */

export const HABIT_CATEGORIES = ["Study", "Health", "Fitness", "Personal Development", "Discipline", "Productivity", "Lifestyle"] as const;
export const TASK_CATEGORIES = ["Study", "College", "Work", "Personal", "Health", "Finance", "Other"] as const;
export const PRIORITIES = ["high", "medium", "low"] as const;
export const TASK_STATUSES = ["not_started", "in_progress", "completed"] as const;
export const WORKOUT_CATEGORIES = ["Chest", "Back", "Shoulders", "Arms", "Legs", "Abs", "Full Body", "Cardio"] as const;
export const YOGA_TYPES = ["Morning Yoga", "Evening Yoga", "Meditation", "Breathing", "Stretching", "Flexibility"] as const;
export const MOODS = ["happy", "excited", "motivated", "normal", "sad", "stressed", "tired"] as const;
export const DIARY_TYPES = ["daily", "weekly", "monthly", "yearly"] as const;
export const EXPENSE_CATEGORIES = ["Food", "Transport", "Education", "Shopping", "Entertainment", "Health", "Bills", "Personal", "Other"] as const;
export const PAYMENT_METHODS = ["Cash", "UPI", "Card", "Bank Transfer", "Wallet", "Other"] as const;
export const EVENT_TYPES = ["event", "workout", "reminder", "task"] as const;
export const COLORS = ["lavender", "pink", "sage", "blue", "beige"] as const;

type ResourceDef = {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  table: any;
  fields: Record<string, FieldDef>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  orderBy?: (t: any) => any;
  dateField?: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  filters?: (q: URLSearchParams, t: any) => SQL[];
  beforeCreate?: (values: Record<string, unknown>, ctx: { userId: string }) => Promise<Record<string, unknown>> | Record<string, unknown>;
  beforeUpdate?: (values: Record<string, unknown>, existing: Record<string, unknown>) => Promise<Record<string, unknown>> | Record<string, unknown>;
  upsertKeys?: string[];
};

export const resources: Record<string, ResourceDef> = {
  habits: {
    table: schema.habits,
    dateField: "startDate",
    orderBy: (t) => [asc(t.sortOrder), asc(t.createdAt)],
    fields: {
      name: { type: "string", required: true, max: 120 },
      category: { type: "enum", values: HABIT_CATEGORIES, default: "Lifestyle" },
      target: { type: "string", max: 120, nullable: true },
      reminderTime: { type: "time", nullable: true },
      startDate: { type: "date", required: true },
      frequency: { type: "enum", values: ["daily", "custom"] as const, default: "daily" },
      days: { type: "json", nullable: true },
      color: { type: "enum", values: COLORS, default: "lavender" },
      sortOrder: { type: "int", default: 0 },
      active: { type: "bool", default: true },
    },
    filters: (q, t) => {
      const conds: SQL[] = [];
      const cat = q.get("category");
      if (cat) conds.push(eq(t.category, cat));
      if (q.get("active") === "true") conds.push(eq(t.active, true));
      if (q.get("active") === "false") conds.push(eq(t.active, false));
      return conds;
    },
  },

  "habit-logs": {
    table: schema.habitLogs,
    dateField: "date",
    orderBy: (t) => [desc(t.date)],
    fields: {
      habitId: { type: "string", required: true },
      date: { type: "date", required: true },
      completedAt: { type: "date", nullable: true },
    },
    filters: (q, t) => {
      const conds: SQL[] = [];
      const habitId = q.get("habitId");
      if (habitId) conds.push(eq(t.habitId, habitId));
      return conds;
    },
  },

  "rule-logs": {
    table: schema.ruleLogs,
    dateField: "date",
    orderBy: (t) => [desc(t.date)],
    fields: {
      ruleId: { type: "string", required: true },
      date: { type: "date", required: true },
    },
    filters: (q, t) => {
      const conds: SQL[] = [];
      const ruleId = q.get("ruleId");
      if (ruleId) conds.push(eq(t.ruleId, ruleId));
      return conds;
    },
  },

  tasks: {
    table: schema.tasks,
    dateField: "dueDate",
    orderBy: (t) => [asc(t.sortOrder), asc(t.dueDate), desc(t.createdAt)],
    fields: {
      title: { type: "string", required: true, max: 200 },
      description: { type: "text", max: 5000, nullable: true },
      category: { type: "enum", values: TASK_CATEGORIES, default: "Personal" },
      priority: { type: "enum", values: PRIORITIES, default: "medium" },
      status: { type: "enum", values: TASK_STATUSES, default: "not_started" },
      startDate: { type: "date", nullable: true },
      dueDate: { type: "date", nullable: true },
      startTime: { type: "time", nullable: true },
      endTime: { type: "time", nullable: true },
      notes: { type: "text", max: 5000, nullable: true },
      sortOrder: { type: "int", default: 0 },
    },
    filters: (q, t) => {
      const conds: SQL[] = [];
      const status = q.get("status");
      if (status && status !== "all") conds.push(eq(t.status, status));
      const priority = q.get("priority");
      if (priority && priority !== "all") conds.push(eq(t.priority, priority));
      const cat = q.get("category");
      if (cat && cat !== "all") conds.push(eq(t.category, cat));
      return conds;
    },
    beforeCreate: (values) => {
      if (values.status === "completed") values.completedAt = new Date();
      return values;
    },
    beforeUpdate: (values, existing) => {
      if ("status" in values) {
        if (values.status === "completed" && existing.status !== "completed") values.completedAt = new Date();
        if (values.status !== "completed") values.completedAt = null;
      }
      return values;
    },
  },

  events: {
    table: schema.events,
    dateField: "date",
    orderBy: (t) => [asc(t.date), asc(t.startTime)],
    fields: {
      title: { type: "string", required: true, max: 200 },
      date: { type: "date", required: true },
      startTime: { type: "time", nullable: true },
      endTime: { type: "time", nullable: true },
      type: { type: "enum", values: EVENT_TYPES, default: "event" },
      color: { type: "enum", values: COLORS, default: "lavender" },
      reminder: { type: "enum", values: ["none", "10m", "30m", "1h", "1d"] as const, default: "none" },
      notes: { type: "text", max: 5000, nullable: true },
    },
    filters: (q, t) => {
      const conds: SQL[] = [];
      const type = q.get("type");
      if (type && type !== "all") conds.push(eq(t.type, type));
      return conds;
    },
  },

  workouts: {
    table: schema.workouts,
    dateField: "date",
    orderBy: (t) => [desc(t.date), desc(t.createdAt)],
    fields: {
      date: { type: "date", required: true },
      name: { type: "string", required: true, max: 160 },
      category: { type: "enum", values: WORKOUT_CATEGORIES, default: "Full Body" },
      sets: { type: "int", nullable: true, min: 0, max: 100 },
      reps: { type: "int", nullable: true, min: 0, max: 1000 },
      weight: { type: "number", nullable: true, min: 0, max: 2000 },
      duration: { type: "int", nullable: true, min: 0, max: 1440 },
      done: { type: "bool", default: false },
      notes: { type: "text", max: 2000, nullable: true },
    },
    filters: (q, t) => {
      const conds: SQL[] = [];
      const cat = q.get("category");
      if (cat && cat !== "all") conds.push(eq(t.category, cat));
      const done = q.get("done");
      if (done === "true") conds.push(eq(t.done, true));
      if (done === "false") conds.push(eq(t.done, false));
      return conds;
    },
  },

  yoga: {
    table: schema.yogaLogs,
    dateField: "date",
    orderBy: (t) => [desc(t.date), desc(t.createdAt)],
    fields: {
      date: { type: "date", required: true },
      type: { type: "enum", values: YOGA_TYPES, default: "Morning Yoga" },
      duration: { type: "int", nullable: true, min: 0, max: 1440 },
      done: { type: "bool", default: false },
      notes: { type: "text", max: 2000, nullable: true },
    },
    filters: (q, t) => {
      const conds: SQL[] = [];
      const type = q.get("type");
      if (type && type !== "all") conds.push(eq(t.type, type));
      return conds;
    },
  },

  diary: {
    table: schema.diaryEntries,
    dateField: "date",
    orderBy: (t) => [desc(t.date), desc(t.updatedAt)],
    fields: {
      date: { type: "date", required: true },
      type: { type: "enum", values: DIARY_TYPES, default: "daily" },
      title: { type: "string", max: 200, default: "" },
      content: { type: "text", max: 100000, default: "" },
      mood: { type: "enum", values: MOODS, default: "normal" },
      tags: { type: "json", nullable: true },
      image: { type: "text", max: 2_000_000, nullable: true },
    },
    filters: (q, t) => {
      const conds: SQL[] = [];
      const type = q.get("type");
      if (type && type !== "all") conds.push(eq(t.type, type));
      const mood = q.get("mood");
      if (mood && mood !== "all") conds.push(eq(t.mood, mood));
      return conds;
    },
    beforeUpdate: (values) => {
      values.updatedAt = new Date();
      return values;
    },
  },

  incomes: {
    table: schema.incomes,
    dateField: "date",
    orderBy: (t) => [desc(t.date), desc(t.createdAt)],
    fields: {
      source: { type: "string", required: true, max: 160 },
      amount: { type: "number", required: true, min: 0 },
      date: { type: "date", required: true },
      description: { type: "text", max: 2000, nullable: true },
    },
  },

  expenses: {
    table: schema.expenses,
    dateField: "date",
    orderBy: (t) => [desc(t.date), desc(t.createdAt)],
    fields: {
      name: { type: "string", required: true, max: 160 },
      amount: { type: "number", required: true, min: 0 },
      category: { type: "enum", values: EXPENSE_CATEGORIES, default: "Other" },
      date: { type: "date", required: true },
      paymentMethod: { type: "enum", values: PAYMENT_METHODS, default: "Cash" },
      description: { type: "text", max: 2000, nullable: true },
    },
    filters: (q, t) => {
      const conds: SQL[] = [];
      const cat = q.get("category");
      if (cat && cat !== "all") conds.push(eq(t.category, cat));
      return conds;
    },
  },

  budgets: {
    table: schema.budgets,
    orderBy: (t) => [asc(t.month), asc(t.category)],
    fields: {
      month: { type: "string", required: true, max: 7 },
      category: { type: "string", max: 40, default: "" },
      amount: { type: "number", required: true, min: 0 },
    },
    upsertKeys: ["month", "category"],
    filters: (q, t) => {
      const conds: SQL[] = [];
      const month = q.get("month");
      if (month) conds.push(eq(t.month, month));
      return conds;
    },
  },

  savings: {
    table: schema.savingsGoals,
    orderBy: (t) => [asc(t.createdAt)],
    fields: {
      name: { type: "string", required: true, max: 160 },
      targetAmount: { type: "number", required: true, min: 0 },
      savedAmount: { type: "number", default: 0, min: 0 },
      deadline: { type: "date", nullable: true },
      color: { type: "enum", values: COLORS, default: "sage" },
    },
  },

  rules: {
    table: schema.rules,
    orderBy: (t) => [asc(t.sortOrder), asc(t.createdAt)],
    fields: {
      text: { type: "string", required: true, max: 300 },
      sortOrder: { type: "int", default: 0 },
      active: { type: "bool", default: true },
    },
    beforeCreate: async (values, ctx) => {
      const db = await getDb();
      const rows = await (db as any).select().from(schema.rules).where(eq(schema.rules.userId, ctx.userId));
      values.sortOrder = rows.length;
      return values;
    },
  },
};

/* ─────────────────────── generic CRUD handler ─────────────────────── */

function rangeConds(def: ResourceDef, q: URLSearchParams, t: unknown): SQL[] {
  const conds: SQL[] = [];
  if (!def.dateField) return conds;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const col = (t as any)[def.dateField];
  if (!col) return conds;
  const from = q.get("from");
  const to = q.get("to");
  const month = q.get("month");
  if (month) {
    conds.push(gte(col, `${month}-01`));
    conds.push(lte(col, `${month}-31`));
  }
  if (from) conds.push(gte(col, from));
  if (to) conds.push(lte(col, to));
  return conds;
}

export async function listResource(
  name: string,
  q: URLSearchParams,
  userId: string
): Promise<Record<string, unknown>[] | { error: string; status: number }> {
  const def = resources[name];
  if (!def) return { error: `Unknown resource: ${name}`, status: 404 };
  const db = await getDb();
  const t = def.table;
  const conds: SQL[] = [eq(t.userId, userId), ...rangeConds(def, q, t), ...(def.filters ? def.filters(q, t) : [])];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let query = (db as any).select().from(t).where(and(...conds));
  if (def.orderBy) query = query.orderBy(...def.orderBy(t));
  const limit = Number(q.get("limit") || 0);
  if (limit > 0) query = query.limit(limit);
  return (await query) as Record<string, unknown>[];
}

export async function createResource(
  name: string,
  body: Record<string, unknown>,
  userId: string
): Promise<Record<string, unknown> | { error: string; status: number }> {
  const def = resources[name];
  if (!def) return { error: `Unknown resource: ${name}`, status: 404 };
  const { values, error } = validate(def.fields, body, "create");
  if (error) return { error, status: 400 };
  let finalValues: Record<string, unknown> = { ...values, userId };
  if (def.beforeCreate) finalValues = await def.beforeCreate(finalValues, { userId });
  const db = await getDb();
  const t = def.table;

  if (def.upsertKeys) {
    const keys = def.upsertKeys;
    const conds = keys.map((k) => eq(t[k], finalValues[k] as string));
    const existing = await (db as any).select().from(t).where(and(eq(t.userId, userId), ...conds)).limit(1);
    if (existing.length > 0) {
      const { userId: _u, ...updateValues } = finalValues;
      const updated = await (db as any)
        .update(t)
        .set(updateValues)
        .where(eq(t.id, existing[0].id))
        .returning();
      return updated[0];
    }
  }
  const inserted = await (db as any).insert(t).values(finalValues).returning();
  return inserted[0];
}

export async function updateResource(
  name: string,
  id: string,
  body: Record<string, unknown>,
  userId: string
): Promise<Record<string, unknown> | { error: string; status: number }> {
  const def = resources[name];
  if (!def) return { error: `Unknown resource: ${name}`, status: 404 };
  const db = await getDb();
  const t = def.table;
  const rows = await (db as any).select().from(t).where(and(eq(t.id, id), eq(t.userId, userId))).limit(1);
  if (rows.length === 0) return { error: "Not found", status: 404 };
  const { values, error } = validate(def.fields, body, "update");
  if (error) return { error, status: 400 };
  let finalValues = values;
  if (def.beforeUpdate) finalValues = await def.beforeUpdate(finalValues, rows[0]);
  if (Object.keys(finalValues).length === 0) return rows[0];
  const updated = await (db as any).update(t).set(finalValues).where(eq(t.id, id)).returning();
  return updated[0];
}

export async function deleteResource(
  name: string,
  id: string,
  userId: string
): Promise<{ ok: true } | { error: string; status: number }> {
  const def = resources[name];
  if (!def) return { error: `Unknown resource: ${name}`, status: 404 };
  const db = await getDb();
  const t = def.table;
  const deleted = await (db as any).delete(t).where(and(eq(t.id, id), eq(t.userId, userId))).returning();
  if (deleted.length === 0) return { error: "Not found", status: 404 };
  return { ok: true };
}

export type { Db };

/** Type guard for failed resource results. */
export function isErr(v: unknown): v is { error: string; status: number } {
  return !!v && typeof v === "object" && "error" in v && "status" in v;
}
