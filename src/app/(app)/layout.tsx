import { getMainUser } from "@/lib/db";
import { resolveAuth } from "@/lib/auth";
import AppShell from "@/components/AppShell";
import LockScreen from "@/components/LockScreen";
import InitError from "@/components/InitError";

export const dynamic = "force-dynamic";

/** Turn a raw initialization error into an actionable, non-sensitive message. */
function classifyInitError(err: unknown): { message: string; code?: string } {
  const raw = err instanceof Error ? err.message : String(err);
  const code = (err as { code?: string } | null)?.code;
  const detail = code ? `${code}` : raw.slice(0, 160);

  if (/DATABASE_URL is not set/i.test(raw)) {
    return {
      message:
        "This deployment has no database connection string. In Vercel: Project → Settings → Environment Variables → add DATABASE_URL (Supabase transaction pooler, port 6543), scoped to Production, then redeploy.",
      code: "DATABASE_URL_MISSING",
    };
  }
  if (/tenant/i.test(raw)) {
    return {
      message:
        "Supabase rejected the pooled connection (wrong pooler cluster or username). The username must be role.project-ref — e.g. p_life_os.gczbodnuxvwurpirenbw — and the host must be your project's pooler host.",
      code: detail,
    };
  }
  if (/password authentication|28P01|28000/i.test(raw)) {
    // pg's message names the username but never the password — safe to show.
    return {
      message:
        "Supabase rejected the database credentials. In Vercel → Settings → Environment Variables, set DATABASE_URL to the full transaction-pooler connection string: username p_life_os.gczbodnuxvwurpirenbw, host aws-0-ap-southeast-2.pooler.supabase.com, port 6543 — then redeploy.",
      code: raw.slice(0, 160),
    };
  }
  if (/invalid url|err_invalid_url/i.test(raw)) {
    const received = raw.match(/\(received: .*\)/)?.[0] ?? "";
    return {
      message:
        "DATABASE_URL isn't a valid connection string. It must look like postgresql://USER:PASSWORD@HOST:6543/postgres — fix the structural issue below (spaces, quotes, placeholders, or port), save the variable in Vercel, and redeploy. " +
        received,
      code: "ERR_INVALID_URL",
    };
  }
  if (/Schema setup failed/i.test(raw)) {
    return {
      message: "The database schema could not be set up. Check the server logs (Vercel → Logs) for the underlying database error.",
      code: detail,
    };
  }
  if (/Sample data seeding failed/i.test(raw)) {
    return {
      message: "Sample data could not be seeded. Check the server logs (Vercel → Logs) for the underlying database error.",
      code: detail,
    };
  }
  if (/ECONNREFUSED|ENOTFOUND|EHOSTUNREACH|ETIMEDOUT|timeout|connection terminated|SUNREACH|getaddrinfo/i.test(raw)) {
    return {
      message:
        "Could not reach the database. Verify the DATABASE_URL host and port — the Supabase transaction pooler uses port 6543.",
      code: detail,
    };
  }
  return {
    message: "Initialization failed. Check the server logs (Vercel → Logs) for the full error.",
    code: detail,
  };
}

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  let user;
  try {
    user = await getMainUser();
  } catch (err) {
    // Log the real error so it shows up in Vercel runtime logs, then render a
    // classified, actionable error screen with bounded retries (no infinite loops).
    console.error("[P Life OS] personal space initialization failed:", err);
    const { message, code } = classifyInitError(err);
    return <InitError message={message} code={code} />;
  }
  const auth = await resolveAuth();

  if (user.pinEnabled && !auth.ok) {
    return <LockScreen />;
  }

  return (
    <AppShell
      theme={user.theme}
      autoLockMinutes={user.autoLockMinutes}
      displayName={user.displayName}
      pinEnabled={user.pinEnabled}
    >
      {children}
    </AppShell>
  );
}
