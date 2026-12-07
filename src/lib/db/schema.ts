import {
  boolean,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

/* ─────────────────────────── auth / sessions ─────────────────────────── */

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  displayName: text("display_name").notNull().default("P"),
  pinHash: text("pin_hash"),
  pinEnabled: boolean("pin_enabled").notNull().default(false),
  autoLockMinutes: integer("auto_lock_minutes").notNull().default(15),
  failedAttempts: integer("failed_attempts").notNull().default(0),
  lockedUntil: timestamp("locked_until", { mode: "date" }),
  theme: text("theme").notNull().default("light"), // light | dark | system
  notifications: boolean("notifications").notNull().default(true),
  reminders: boolean("reminders").notNull().default(true),
  createdAt: timestamp("created_at", { mode: "date" }).notNull().defaultNow(),
});

export const sessions = pgTable(
  "sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tokenHash: text("token_hash").notNull().unique(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { mode: "date" }).notNull(),
    lastSeenAt: timestamp("last_seen_at", { mode: "date" }).notNull().defaultNow(),
    createdAt: timestamp("created_at", { mode: "date" }).notNull().defaultNow(),
  },
  (t) => [index("sessions_user_idx").on(t.userId)]
);

/* ─────────────────────────────── habits ──────────────────────────────── */

export const habits = pgTable(
  "habits",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    category: text("category").notNull().default("Lifestyle"),
    target: text("target"),
    reminderTime: text("reminder_time"),
    startDate: date("start_date", { mode: "string" }).notNull(),
    frequency: text("frequency").notNull().default("daily"), // daily | custom
    days: jsonb("days").$type<number[]>().notNull().default([0, 1, 2, 3, 4, 5, 6]),
    color: text("color").notNull().default("lavender"),
    sortOrder: integer("sort_order").notNull().default(0),
    active: boolean("active").notNull().default(true),
    createdAt: timestamp("created_at", { mode: "date" }).notNull().defaultNow(),
  },
  (t) => [index("habits_user_idx").on(t.userId)]
);

export const habitLogs = pgTable(
  "habit_logs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    habitId: uuid("habit_id")
      .notNull()
      .references(() => habits.id, { onDelete: "cascade" }),
    date: date("date", { mode: "string" }).notNull(),
    completedAt: timestamp("completed_at", { mode: "date" }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("habit_logs_unique").on(t.habitId, t.date),
    index("habit_logs_user_date_idx").on(t.userId, t.date),
  ]
);

/* ─────────────────────────────── tasks ───────────────────────────────── */

export const tasks = pgTable(
  "tasks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    description: text("description"),
    category: text("category").notNull().default("Personal"),
    priority: text("priority").notNull().default("medium"), // high | medium | low
    status: text("status").notNull().default("not_started"), // not_started | in_progress | completed
    startDate: date("start_date", { mode: "string" }),
    dueDate: date("due_date", { mode: "string" }),
    startTime: text("start_time"),
    endTime: text("end_time"),
    notes: text("notes"),
    sortOrder: integer("sort_order").notNull().default(0),
    completedAt: timestamp("completed_at", { mode: "date" }),
    createdAt: timestamp("created_at", { mode: "date" }).notNull().defaultNow(),
  },
  (t) => [index("tasks_user_idx").on(t.userId), index("tasks_user_due_idx").on(t.userId, t.dueDate)]
);

/* ───────────────────────────── calendar ──────────────────────────────── */

export const events = pgTable(
  "events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    date: date("date", { mode: "string" }).notNull(),
    startTime: text("start_time"),
    endTime: text("end_time"),
    type: text("type").notNull().default("event"), // event | workout | reminder | task
    color: text("color").notNull().default("lavender"),
    reminder: text("reminder").notNull().default("none"), // none | 10m | 30m | 1h | 1d
    notes: text("notes"),
    createdAt: timestamp("created_at", { mode: "date" }).notNull().defaultNow(),
  },
  (t) => [index("events_user_date_idx").on(t.userId, t.date)]
);

/* ─────────────────────────── workout & yoga ──────────────────────────── */

export const workouts = pgTable(
  "workouts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    date: date("date", { mode: "string" }).notNull(),
    name: text("name").notNull(),
    category: text("category").notNull().default("Full Body"),
    sets: integer("sets"),
    reps: integer("reps"),
    weight: numeric("weight", { precision: 8, scale: 2, mode: "number" }),
    duration: integer("duration"), // minutes
    done: boolean("done").notNull().default(false),
    notes: text("notes"),
    createdAt: timestamp("created_at", { mode: "date" }).notNull().defaultNow(),
  },
  (t) => [index("workouts_user_date_idx").on(t.userId, t.date)]
);

export const yogaLogs = pgTable(
  "yoga_logs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    date: date("date", { mode: "string" }).notNull(),
    type: text("type").notNull().default("Morning Yoga"),
    duration: integer("duration"), // minutes
    done: boolean("done").notNull().default(false),
    notes: text("notes"),
    createdAt: timestamp("created_at", { mode: "date" }).notNull().defaultNow(),
  },
  (t) => [index("yoga_user_date_idx").on(t.userId, t.date)]
);

/* ─────────────────────────────── diary ───────────────────────────────── */

export const diaryEntries = pgTable(
  "diary_entries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    date: date("date", { mode: "string" }).notNull(),
    type: text("type").notNull().default("daily"), // daily | weekly | monthly | yearly
    title: text("title").notNull().default(""),
    content: text("content").notNull().default(""),
    mood: text("mood").notNull().default("normal"),
    tags: jsonb("tags").$type<string[]>().notNull().default([]),
    image: text("image"), // optional data-URL
    createdAt: timestamp("created_at", { mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { mode: "date" }).notNull().defaultNow(),
  },
  (t) => [index("diary_user_date_idx").on(t.userId, t.date)]
);

/* ─────────────────────────────── money ───────────────────────────────── */

export const incomes = pgTable(
  "incomes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    source: text("source").notNull(),
    amount: numeric("amount", { precision: 14, scale: 2, mode: "number" }).notNull(),
    date: date("date", { mode: "string" }).notNull(),
    description: text("description"),
    createdAt: timestamp("created_at", { mode: "date" }).notNull().defaultNow(),
  },
  (t) => [index("incomes_user_date_idx").on(t.userId, t.date)]
);

export const expenses = pgTable(
  "expenses",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    amount: numeric("amount", { precision: 14, scale: 2, mode: "number" }).notNull(),
    category: text("category").notNull().default("Other"),
    date: date("date", { mode: "string" }).notNull(),
    paymentMethod: text("payment_method").notNull().default("Cash"),
    description: text("description"),
    createdAt: timestamp("created_at", { mode: "date" }).notNull().defaultNow(),
  },
  (t) => [index("expenses_user_date_idx").on(t.userId, t.date)]
);

export const budgets = pgTable(
  "budgets",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    month: text("month").notNull(), // YYYY-MM
    category: text("category").notNull().default(""), // "" = overall budget
    amount: numeric("amount", { precision: 14, scale: 2, mode: "number" }).notNull(),
    updatedAt: timestamp("updated_at", { mode: "date" }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("budgets_unique").on(t.userId, t.month, t.category)]
);

export const savingsGoals = pgTable(
  "savings_goals",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    targetAmount: numeric("target_amount", { precision: 14, scale: 2, mode: "number" }).notNull(),
    savedAmount: numeric("saved_amount", { precision: 14, scale: 2, mode: "number" }).notNull().default(0),
    deadline: date("deadline", { mode: "string" }),
    color: text("color").notNull().default("sage"),
    createdAt: timestamp("created_at", { mode: "date" }).notNull().defaultNow(),
  },
  (t) => [index("savings_user_idx").on(t.userId)]
);

/* ─────────────────────────────── rules ───────────────────────────────── */

export const rules = pgTable(
  "rules",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    text: text("text").notNull(),
    sortOrder: integer("sort_order").notNull().default(0),
    active: boolean("active").notNull().default(true),
    createdAt: timestamp("created_at", { mode: "date" }).notNull().defaultNow(),
  },
  (t) => [index("rules_user_idx").on(t.userId)]
);

export const ruleLogs = pgTable(
  "rule_logs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    ruleId: uuid("rule_id")
      .notNull()
      .references(() => rules.id, { onDelete: "cascade" }),
    date: date("date", { mode: "string" }).notNull(),
    followedAt: timestamp("followed_at", { mode: "date" }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("rule_logs_unique").on(t.ruleId, t.date),
    index("rule_logs_user_date_idx").on(t.userId, t.date),
  ]
);

/* ────────────────────────────── profile ──────────────────────────────── */

export const profiles = pgTable("profiles", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  fullName: text("full_name").notNull().default(""),
  photo: text("photo"), // optional data-URL
  introduction: text("introduction").notNull().default(""),
  dob: date("dob", { mode: "string" }),
  education: text("education").notNull().default(""),
  college: text("college").notNull().default(""),
  branch: text("branch").notNull().default(""),
  currentGoals: text("current_goals").notNull().default(""),
  skills: text("skills").notNull().default(""),
  interests: text("interests").notNull().default(""),
  strengths: text("strengths").notNull().default(""),
  ambitions: text("ambitions").notNull().default(""),
  achievements: text("achievements").notNull().default(""),
  myVision: text("my_vision").notNull().default(""),
  vision: jsonb("vision")
    .$type<{ whoIam?: string; become?: string; achieve?: string; longTerm?: string; plans?: string }>()
    .notNull()
    .default({}),
  updatedAt: timestamp("updated_at", { mode: "date" }).notNull().defaultNow(),
});

export type User = typeof users.$inferSelect;
export type Habit = typeof habits.$inferSelect;
export type HabitLog = typeof habitLogs.$inferSelect;
export type Task = typeof tasks.$inferSelect;
export type CalendarEvent = typeof events.$inferSelect;
export type Workout = typeof workouts.$inferSelect;
export type YogaLog = typeof yogaLogs.$inferSelect;
export type DiaryEntry = typeof diaryEntries.$inferSelect;
export type Income = typeof incomes.$inferSelect;
export type Expense = typeof expenses.$inferSelect;
export type Budget = typeof budgets.$inferSelect;
export type SavingsGoal = typeof savingsGoals.$inferSelect;
export type Rule = typeof rules.$inferSelect;
export type RuleLog = typeof ruleLogs.$inferSelect;
export type Profile = typeof profiles.$inferSelect;
