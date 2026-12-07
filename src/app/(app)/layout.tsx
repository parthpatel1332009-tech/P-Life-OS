import { getMainUser } from "@/lib/db";
import { resolveAuth } from "@/lib/auth";
import AppShell from "@/components/AppShell";
import LockScreen from "@/components/LockScreen";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  let user;
  try {
    user = await getMainUser();
  } catch {
    // Database not ready yet (first request while schema bootstraps) — retry shortly.
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[var(--app)] text-center">
        <p className="text-sm font-medium text-[var(--muted)]">Preparing your personal space…</p>
        <a href="/habits" className="btn btn-primary">
          Retry now
        </a>
        <meta httpEquiv="refresh" content="2;url=/habits" />
      </div>
    );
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
