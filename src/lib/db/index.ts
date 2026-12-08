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

function errMsg(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

/** Mask the password segment of a connection string for safe display/logging. */
function maskDbUrl(u: string): string {
  const hasScheme = /^postgres/i.test(u);
  if (u.includes("@")) {
    // Mask everything between the first ":" after the user segment and the
    // last "@" (greedy — passwords may contain "@").
    return hasScheme
      ? u.replace(/^(postgres(?:ql)?:\/\/[^:\/@]+):.*@/, "$1:***@")
      : u.replace(/^([^:\/@\s]+):.*@/, "$1:***@");
  }
  // No "@": the segment after the first ":" is ambiguous (password with the
  // host missing, or a broken port). Mask it — never risk showing a password.
  return hasScheme
    ? u.replace(/^(postgres(?:ql)?:\/\/[^:\/@]+):.+$/, "$1:***")
    : u.replace(/^([^:\/@\s]+):.+$/, "$1:***");
}

/**
 * Make a pasted DATABASE_URL parseable when possible. Candidates are tried
 * in order: as-is (trimmed/unquoted), whitespace stripped, missing scheme
 * added, and — for known Supabase hosts — a rebuilt port (pooler → 6543,
 * direct → 5432). Returns the original string when nothing parses so the
 * caller can surface a precise, masked error.
 */
function normalizeDbUrl(raw: string): string {
  let base = raw.trim();
  if ((base.startsWith('"') && base.endsWith('"')) || (base.startsWith("'") && base.endsWith("'"))) {
    base = base.slice(1, -1).trim();
  }

  const candidates: string[] = [base];
  const nospace = base.replace(/\s+/g, "");
  if (nospace !== base) candidates.push(nospace);
  // Invisible format characters (zero-width spaces, BOM, soft hyphen…) break
  // URL parsing while rendering as a perfectly normal string.
  const nocf = base.replace(/\p{Cf}/gu, "");
  if (nocf !== base) candidates.push(nocf);
  for (const c of [...candidates]) {
    if (!/^postgres/i.test(c) && c.includes("@")) candidates.push(`postgresql://${c}`);
  }
  // Password containing unencoded authority-breaking characters (#, ?, /, @…):
  // percent-encode the password segment (pg decodes it again before auth).
  for (const c of [...candidates]) {
    if (!/^postgres/i.test(c)) continue;
    const schemeEnd = c.indexOf("//") + 2;
    const lastAt = c.lastIndexOf("@");
    if (schemeEnd >= 2 && lastAt > schemeEnd) {
      const userinfo = c.slice(schemeEnd, lastAt);
      const rest = c.slice(lastAt + 1);
      const colon = userinfo.indexOf(":");
      if (colon > -1) {
        const rebuilt =
          c.slice(0, schemeEnd) +
          userinfo.slice(0, colon) +
          ":" +
          encodeURIComponent(userinfo.slice(colon + 1)) +
          "@" +
          rest;
        if (rebuilt !== c) candidates.push(rebuilt);
      }
    }
  }

  // 1) any candidate that parses as-is wins
  for (const c of candidates) {
    try {
      new URL(c);
      if (c !== base) console.warn("[P Life OS] normalized DATABASE_URL (scheme/whitespace repair applied)");
      return c;
    } catch {
      /* try next */
    }
  }

  // 2) rebuild a broken port on known Supabase hosts
  for (const c of candidates) {
    const m = c.match(/^(postgresql:\/\/[^@/]+@)([^/?#]+)([/?#].*)?$/);
    if (!m) continue;
    const rest = m[3] || "";
    const authority = m[2];
    const lastColon = authority.lastIndexOf(":");
    const hostname = lastColon > 0 ? authority.slice(0, lastColon) : authority;
    if (/pooler\.supabase\.com$/i.test(hostname) || /supabase\.co$/i.test(hostname)) {
      const port = /pooler\.supabase\.com$/i.test(hostname) ? "6543" : "5432";
      const tail = rest.startsWith("/") || rest.startsWith("?") || rest.startsWith("#") ? rest : "/postgres";
      const rebuilt = `${m[1]}${hostname}:${port}${tail}`;
      try {
        new URL(rebuilt);
        console.warn("[P Life OS] repaired malformed DATABASE_URL →", `${hostname}:${port}`);
        return rebuilt;
      } catch {
        /* try next */
      }
    }
  }

  return base;
}

function makePool(url: string): Pool {
  const pool = new Pool({
    connectionString: url,
    max: 10,
    // Fail fast with a clear error instead of hanging a serverless invocation.
    connectionTimeoutMillis: 10_000,
    ssl: url.includes("localhost") || url.includes("127.0.0.1") ? false : { rejectUnauthorized: false },
  });
  // An idle-client error would otherwise crash the process (unhandled 'error' event).
  pool.on("error", (err) => {
    console.error("[P Life OS] idle pool client error:", errMsg(err));
  });
  return pool;
}

/**
 * Supabase shared-pooler cluster index is per-project and cannot be derived
 * from the region (aws-0 is NOT a safe default). When the configured cluster
 * rejects the tenant, retry once on the sibling cluster in the same region.
 * Only applies to `aws-N-….pooler.supabase.com` hosts; any other URL is tried as-is.
 */
function alternatePoolerUrl(url: string): string | null {
  const m = url.match(/^(postgresql:\/\/[^@]+@)aws-(\d+)(-[^:@/]+\.pooler\.supabase\.com)(:\d+\/.*)$/i);
  if (!m) return null;
  const next = Number(m[2]) === 0 ? 1 : 0;
  return `${m[1]}aws-${next}${m[3]}${m[4]}`;
}

/** Supabase pooler: "tenant/user … not found" means wrong cluster (or username). */
function isTenantError(err: unknown): boolean {
  return /tenant/i.test(errMsg(err));
}

async function createDb(): Promise<Db> {
  const rawUrl = process.env.DATABASE_URL;
  const url = rawUrl ? normalizeDbUrl(rawUrl) : undefined;
  if (url) {
    try {
      new URL(url);
    } catch {
      // Surface the exact (password-masked) value we received so the owner can
      // see the structural defect without the secret ever being displayed.
      const err = new Error(`Invalid URL (received: ${maskDbUrl(url)})`);
      (err as NodeJS.ErrnoException).code = "ERR_INVALID_URL";
      throw err;
    }
    // Preflight the connection so failures surface with a clear message and so a
    // wrong Supabase pooler cluster is corrected automatically before first use.
    const alternate = alternatePoolerUrl(url);
    const pool = makePool(url);
    try {
      await pool.query("SELECT 1");
    } catch (err) {
      await pool.end().catch(() => {});
      if (!alternate) throw err;
      const altPool = makePool(alternate);
      try {
        await altPool.query("SELECT 1");
        console.warn(
          "[P Life OS] configured pooler cluster was rejected; using alternate cluster:",
          new URL(alternate).host
        );
        return drizzlePg(altPool, { schema });
      } catch (altErr) {
        await altPool.end().catch(() => {});
        // If the original failed on tenant routing, the alternate got further —
        // report its (more accurate) error; otherwise report the original.
        throw isTenantError(err) ? altErr : err;
      }
    }
    return drizzlePg(pool, { schema });
  }

  if (process.env.VERCEL) {
    // Never fall back to PGlite on Vercel: /var/task is read-only (mkdir throws)
    // and an ephemeral WASM database would silently lose all data per cold start.
    throw new Error(
      "DATABASE_URL is not set. In Vercel: Project → Settings → Environment Variables → " +
        'add DATABASE_URL with your Supabase transaction-pooler connection string (port 6543), ' +
        "scope it to Production, and redeploy."
    );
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

  try {
    await exec(DDL);
  } catch (err) {
    throw new Error(`Schema setup failed: ${errMsg(err)}`);
  }

  try {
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
  } catch (err) {
    throw new Error(`Sample data seeding failed: ${errMsg(err)}`);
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
