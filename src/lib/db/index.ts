import { PGlite } from "@electric-sql/pglite";
import { drizzle as drizzlePglite, type PgliteDatabase } from "drizzle-orm/pglite";
import { drizzle as drizzlePg, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import fs from "node:fs";
import path from "node:path";
import { DDL, SAMPLE_HABITS, SAMPLE_RULES } from "./ddl";
import * as schema from "./schema";

export type Db = PgliteDatabase<typeof schema> | NodePgDatabase<typeof schema>;

const DATA_DIR = path.join(process.cwd(), ".data");

function getPool(): Pool {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  return new Pool({
    connectionString: url,
    max: 10,
    ssl: url.includes("localhost") || url.includes("127.0.0.1") ? false : { rejectUnauthorized: false },
  });
}

async function createDb(): Promise<Db> {
  if (process.env.DATABASE_URL) {
    const pool = getPool();
    return drizzlePg(pool, { schema });
  }
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const pglite = new PGlite(path.join(DATA_DIR, "pglite"));
  await pglite.waitReady;
  return drizzlePglite(pglite, { schema });
}

/** Run DDL + first-run seeding exactly once per process. */
async function ensureSchema(db: Db): Promise<void> {
  const exec = async (sql: string) => {
    // Both drivers expose a raw client under $client with .query / .exec
    const client = (db as unknown as { $client: unknown }).$client;
    if (client && typeof (client as { exec?: unknown }).exec === "function") {
      await (client as { exec: (s: string) => Promise<unknown> }).exec(sql);
    } else if (client && typeof (client as { query?: unknown }).query === "function") {
      await (client as { query: (s: string) => Promise<unknown> }).query(sql);
    } else {
      throw new Error("Unsupported database client");
    }
  };

  await exec(DDL);

  // First run: create the single app user + sample data.
  const existing = await (db as any).select().from(schema.users).limit(1);
  if (existing.length === 0) {
    const [user] = await (db as any)
      .insert(schema.users)
      .values({})
      .returning();
    const today = new Date().toISOString().slice(0, 10);
    await (db as any).insert(schema.habits).values(
      SAMPLE_HABITS.map((h, i) => ({
        userId: user.id,
        name: h.name,
        category: h.category,
        target: h.target || null,
        reminderTime: h.reminderTime || null,
        startDate: today,
        color: h.color,
        sortOrder: i,
      }))
    );
    await (db as any).insert(schema.rules).values(
      SAMPLE_RULES.map((text, i) => ({ userId: user.id, text, sortOrder: i }))
    );
    await (db as any).insert(schema.profiles).values({ userId: user.id });
  } else {
    const profiles = await (db as any).select().from(schema.profiles).limit(1);
    if (profiles.length === 0) {
      await (db as any).insert(schema.profiles).values({ userId: existing[0].id });
    }
  }
}

/**
 * Get the initialized database.
 * The instance is cached on globalThis so that every module graph in the
 * process (pages, server components, route handlers, HMR reloads) shares ONE
 * connection — critical for PGlite, which must be single-instance per directory.
 */
export async function getDb(): Promise<Db> {
  const g = globalThis as unknown as {
    __plosDb?: Db;
    __plosDbReady?: Promise<void>;
  };
  if (!g.__plosDb) {
    g.__plosDb = await createDb();
  }
  if (!g.__plosDbReady) {
    const db = g.__plosDb;
    g.__plosDbReady = ensureSchema(db).catch((err) => {
      g.__plosDbReady = undefined;
      throw err;
    });
  }
  await g.__plosDbReady;
  return g.__plosDb;
}

/** The single application user (auto-created). */
export async function getMainUser(): Promise<schema.User> {
  const db = await getDb();
  const rows = await (db as any).select().from(schema.users).limit(1);
  if (rows.length === 0) throw new Error("Database not initialized");
  return rows[0] as schema.User;
}

export { schema };
