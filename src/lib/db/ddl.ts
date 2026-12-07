/**
 * Auto-migration DDL — executed once on first visit (and after upgrades).
 * Must stay in sync with src/lib/db/schema.ts.
 * Written with CREATE ... IF NOT EXISTS so it is safe to run repeatedly.
 */
export const DDL = `
CREATE TABLE IF NOT EXISTS users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  display_name text NOT NULL DEFAULT 'P',
  pin_hash text,
  pin_enabled boolean NOT NULL DEFAULT false,
  auto_lock_minutes integer NOT NULL DEFAULT 15,
  failed_attempts integer NOT NULL DEFAULT 0,
  locked_until timestamp,
  theme text NOT NULL DEFAULT 'light',
  notifications boolean NOT NULL DEFAULT true,
  reminders boolean NOT NULL DEFAULT true,
  created_at timestamp NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  token_hash text NOT NULL UNIQUE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at timestamp NOT NULL,
  last_seen_at timestamp NOT NULL DEFAULT now(),
  created_at timestamp NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS sessions_user_idx ON sessions(user_id);

CREATE TABLE IF NOT EXISTS habits (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name text NOT NULL,
  category text NOT NULL DEFAULT 'Lifestyle',
  target text,
  reminder_time text,
  start_date date NOT NULL,
  frequency text NOT NULL DEFAULT 'daily',
  days jsonb NOT NULL DEFAULT '[0,1,2,3,4,5,6]',
  color text NOT NULL DEFAULT 'lavender',
  sort_order integer NOT NULL DEFAULT 0,
  active boolean NOT NULL DEFAULT true,
  created_at timestamp NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS habits_user_idx ON habits(user_id);

CREATE TABLE IF NOT EXISTS habit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  habit_id uuid NOT NULL REFERENCES habits(id) ON DELETE CASCADE,
  date date NOT NULL,
  completed_at timestamp NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS habit_logs_unique ON habit_logs(habit_id, date);
CREATE INDEX IF NOT EXISTS habit_logs_user_date_idx ON habit_logs(user_id, date);

CREATE TABLE IF NOT EXISTS tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title text NOT NULL,
  description text,
  category text NOT NULL DEFAULT 'Personal',
  priority text NOT NULL DEFAULT 'medium',
  status text NOT NULL DEFAULT 'not_started',
  start_date date,
  due_date date,
  start_time text,
  end_time text,
  notes text,
  sort_order integer NOT NULL DEFAULT 0,
  completed_at timestamp,
  created_at timestamp NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS tasks_user_idx ON tasks(user_id);
CREATE INDEX IF NOT EXISTS tasks_user_due_idx ON tasks(user_id, due_date);

CREATE TABLE IF NOT EXISTS events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title text NOT NULL,
  date date NOT NULL,
  start_time text,
  end_time text,
  type text NOT NULL DEFAULT 'event',
  color text NOT NULL DEFAULT 'lavender',
  reminder text NOT NULL DEFAULT 'none',
  notes text,
  created_at timestamp NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS events_user_date_idx ON events(user_id, date);

CREATE TABLE IF NOT EXISTS workouts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  date date NOT NULL,
  name text NOT NULL,
  category text NOT NULL DEFAULT 'Full Body',
  sets integer,
  reps integer,
  weight numeric(8,2),
  duration integer,
  done boolean NOT NULL DEFAULT false,
  notes text,
  created_at timestamp NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS workouts_user_date_idx ON workouts(user_id, date);

CREATE TABLE IF NOT EXISTS yoga_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  date date NOT NULL,
  type text NOT NULL DEFAULT 'Morning Yoga',
  duration integer,
  done boolean NOT NULL DEFAULT false,
  notes text,
  created_at timestamp NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS yoga_user_date_idx ON yoga_logs(user_id, date);

CREATE TABLE IF NOT EXISTS diary_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  date date NOT NULL,
  type text NOT NULL DEFAULT 'daily',
  title text NOT NULL DEFAULT '',
  content text NOT NULL DEFAULT '',
  mood text NOT NULL DEFAULT 'normal',
  tags jsonb NOT NULL DEFAULT '[]',
  image text,
  created_at timestamp NOT NULL DEFAULT now(),
  updated_at timestamp NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS diary_user_date_idx ON diary_entries(user_id, date);

CREATE TABLE IF NOT EXISTS incomes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  source text NOT NULL,
  amount numeric(14,2) NOT NULL,
  date date NOT NULL,
  description text,
  created_at timestamp NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS incomes_user_date_idx ON incomes(user_id, date);

CREATE TABLE IF NOT EXISTS expenses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name text NOT NULL,
  amount numeric(14,2) NOT NULL,
  category text NOT NULL DEFAULT 'Other',
  date date NOT NULL,
  payment_method text NOT NULL DEFAULT 'Cash',
  description text,
  created_at timestamp NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS expenses_user_date_idx ON expenses(user_id, date);

CREATE TABLE IF NOT EXISTS budgets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  month text NOT NULL,
  category text NOT NULL DEFAULT '',
  amount numeric(14,2) NOT NULL,
  updated_at timestamp NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS budgets_unique ON budgets(user_id, month, category);

CREATE TABLE IF NOT EXISTS savings_goals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name text NOT NULL,
  target_amount numeric(14,2) NOT NULL,
  saved_amount numeric(14,2) NOT NULL DEFAULT 0,
  deadline date,
  color text NOT NULL DEFAULT 'sage',
  created_at timestamp NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS savings_user_idx ON savings_goals(user_id);

CREATE TABLE IF NOT EXISTS rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  text text NOT NULL,
  sort_order integer NOT NULL DEFAULT 0,
  active boolean NOT NULL DEFAULT true,
  created_at timestamp NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS rules_user_idx ON rules(user_id);

CREATE TABLE IF NOT EXISTS rule_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  rule_id uuid NOT NULL REFERENCES rules(id) ON DELETE CASCADE,
  date date NOT NULL,
  followed_at timestamp NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS rule_logs_unique ON rule_logs(rule_id, date);
CREATE INDEX IF NOT EXISTS rule_logs_user_date_idx ON rule_logs(user_id, date);

CREATE TABLE IF NOT EXISTS profiles (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  full_name text NOT NULL DEFAULT '',
  photo text,
  introduction text NOT NULL DEFAULT '',
  dob date,
  education text NOT NULL DEFAULT '',
  college text NOT NULL DEFAULT '',
  branch text NOT NULL DEFAULT '',
  current_goals text NOT NULL DEFAULT '',
  skills text NOT NULL DEFAULT '',
  interests text NOT NULL DEFAULT '',
  strengths text NOT NULL DEFAULT '',
  ambitions text NOT NULL DEFAULT '',
  achievements text NOT NULL DEFAULT '',
  my_vision text NOT NULL DEFAULT '',
  vision jsonb NOT NULL DEFAULT '{}',
  updated_at timestamp NOT NULL DEFAULT now()
);
`;

/** Sample habits seeded on first run (editable / deletable). */
export const SAMPLE_HABITS: Array<{
  name: string;
  category: string;
  target?: string;
  reminderTime?: string;
  color: string;
}> = [
  { name: "Wake up early", category: "Discipline", target: "Before 6:00 AM", reminderTime: "05:45", color: "lavender" },
  { name: "Make my bed", category: "Lifestyle", target: "", reminderTime: "06:15", color: "beige" },
  { name: "Drink enough water", category: "Health", target: "8 glasses", reminderTime: "09:00", color: "blue" },
  { name: "Exercise", category: "Fitness", target: "30 min", reminderTime: "07:00", color: "sage" },
  { name: "Practice yoga", category: "Fitness", target: "20 min", reminderTime: "07:30", color: "pink" },
  { name: "Read books", category: "Personal Development", target: "20 pages", reminderTime: "21:00", color: "lavender" },
  { name: "Study for college", category: "Study", target: "2 hours", reminderTime: "17:00", color: "blue" },
  { name: "Practice C programming", category: "Study", target: "1 hour", reminderTime: "18:30", color: "sage" },
  { name: "Complete assignments", category: "Productivity", target: "", reminderTime: "16:00", color: "pink" },
  { name: "Avoid unnecessary phone usage", category: "Discipline", target: "< 1 hour", reminderTime: "20:00", color: "beige" },
  { name: "Eat healthy food", category: "Health", target: "", reminderTime: "13:00", color: "sage" },
  { name: "Meditate", category: "Health", target: "10 min", reminderTime: "06:30", color: "lavender" },
  { name: "Sleep on time", category: "Lifestyle", target: "Before 11:00 PM", reminderTime: "22:30", color: "blue" },
];

/** Sample personal rules seeded on first run. */
export const SAMPLE_RULES: string[] = [
  "Wake up early.",
  "Never skip studying.",
  "Exercise every day.",
  "Avoid wasting time.",
  "Control unnecessary phone usage.",
  "Complete important work on time.",
  "Maintain discipline.",
  "Sleep on time.",
];
