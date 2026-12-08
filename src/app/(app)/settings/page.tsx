"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { api, cn, todayStr } from "@/lib/client";
import { Field, Input, Logo, Modal, PageLoader, Select, toast as toastFn } from "@/components/ui";

type Status = {
  pinEnabled: boolean;
  pinSet: boolean;
  authenticated: boolean;
  autoLockMinutes: number;
  displayName: string;
  theme: string;
  notifications: boolean;
  reminders: boolean;
};

const CSV_ENTITIES = [
  ["habits", "Habits"],
  ["habitLogs", "Habit history"],
  ["tasks", "Tasks"],
  ["events", "Calendar events"],
  ["workouts", "Workouts"],
  ["yoga", "Yoga sessions"],
  ["diary", "Diary entries"],
  ["incomes", "Income"],
  ["expenses", "Expenses"],
  ["budgets", "Budgets"],
  ["savings", "Savings goals"],
  ["rules", "Rules"],
  ["ruleLogs", "Rule history"],
  ["profile", "Profile"],
];

export default function SettingsPage() {
  const router = useRouter();
  const [status, setStatus] = useState<Status | null>(null);
  const [busy, setBusy] = useState(false);
  const [pinModal, setPinModal] = useState<null | "setup" | "change" | "disable">(null);
  const [pin1, setPin1] = useState("");
  const [pin2, setPin2] = useState("");
  const [pinErr, setPinErr] = useState("");
  const [csvEntity, setCsvEntity] = useState("habits");
  const fileRef = useRef<HTMLInputElement>(null);
  const [importing, setImporting] = useState(false);

  const load = useCallback(async () => {
    try {
      const [s, st] = await Promise.all([api<{ item: Status }>("/api/settings"), api<Status>("/api/auth/status")]);
      setStatus({ ...s.item, ...st });
    } catch (e: any) {
      toastFn(e.message || "Failed to load settings", "error");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const patch = async (body: Record<string, unknown>, successMsg: string) => {
    setBusy(true);
    try {
      const d = await api<{ item: Status }>("/api/settings", { method: "PATCH", body });
      setStatus((s) => (s ? { ...s, ...d.item } : s));
      if ("theme" in body) {
        const t = String(body.theme);
        localStorage.setItem("plos-theme", t);
        const dark = t === "dark" || (t === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
        document.documentElement.classList.toggle("dark", dark);
      }
      toastFn(successMsg);
    } catch (e: any) {
      toastFn(e.message || "Could not save", "error");
    } finally {
      setBusy(false);
    }
  };

  const submitPin = async () => {
    setPinErr("");
    if (!/^\d{4}$/.test(pin1)) return setPinErr("PIN must be exactly 4 digits");
    if (pinModal === "setup" && pin1 !== pin2) return setPinErr("PINs do not match");
    setBusy(true);
    try {
      if (pinModal === "setup") {
        await api("/api/auth/setup", { method: "POST", body: { pin: pin1 } });
        toastFn("PIN lock enabled 🔒");
      } else if (pinModal === "change") {
        await api("/api/auth/change-pin", { method: "POST", body: { currentPin: pin2, newPin: pin1 } });
        toastFn("PIN changed ✓");
      } else if (pinModal === "disable") {
        await api("/api/auth/change-pin", { method: "DELETE", body: { currentPin: pin1 } });
        toastFn("PIN lock disabled");
      }
      setPinModal(null);
      setPin1("");
      setPin2("");
      await load();
    } catch (e: any) {
      setPinErr(e.message || "Operation failed");
    } finally {
      setBusy(false);
    }
  };

  const lockNow = async () => {
    try {
      await api("/api/auth/lock", { method: "POST" });
      window.location.href = "/habits";
    } catch {
      /* ignore */
    }
  };

  const exportJson = async () => {
    try {
      const res = await fetch("/api/export?format=json");
      if (!res.ok) throw new Error("Export failed");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `p-life-os-backup-${todayStr()}.json`;
      a.click();
      URL.revokeObjectURL(url);
      toastFn("Backup downloaded ✓");
    } catch (e: any) {
      toastFn(e.message || "Export failed", "error");
    }
  };

  const exportCsv = async () => {
    try {
      const res = await fetch(`/api/export?format=csv&entity=${csvEntity}`);
      if (!res.ok) throw new Error("Export failed");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `p-life-os-${csvEntity}-${todayStr()}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      toastFn("CSV downloaded ✓");
    } catch (e: any) {
      toastFn(e.message || "Export failed", "error");
    }
  };

  const importFile = async (file: File | undefined) => {
    if (!file) return;
    setImporting(true);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const data = parsed.data || parsed;
      if (!data || typeof data !== "object") throw new Error("Invalid backup file");
      const res = await api<{ restored: number }>("/api/import", { method: "POST", body: { data } });
      toastFn(`Restored ${res.restored} records ✓`);
      setTimeout(() => window.location.reload(), 800);
    } catch (e: any) {
      toastFn(e.message || "Import failed — is this a valid P Life OS backup?", "error");
    } finally {
      setImporting(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  if (!status) return <PageLoader label="Loading settings…" />;

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Settings</h1>
        <p className="text-[13px] text-[var(--muted)]">Security, appearance, notifications and your data</p>
      </div>

      {/* profile */}
      <Section icon="👤" title="Profile" description="How the app addresses you">
        <Field label="Display name">
          <div className="flex gap-2">
            <Input value={status.displayName} onChange={(e) => setStatus({ ...status, displayName: e.target.value })} />
            <button className="btn btn-primary shrink-0" disabled={busy} onClick={() => void patch({ displayName: status.displayName }, "Name saved")}>
              Save
            </button>
          </div>
        </Field>
      </Section>

      {/* appearance */}
      <Section icon="🎨" title="Appearance" description="Light, dark or match your system">
        <div className="flex gap-2">
          {[
            ["light", "☀️ Light"],
            ["dark", "🌙 Dark"],
            ["system", "💻 System"],
          ].map(([v, l]) => (
            <button
              key={v}
              onClick={() => void patch({ theme: v }, "Theme updated")}
              className={cn("btn flex-1", status.theme === v ? "btn-soft" : "btn-ghost")}
              disabled={busy}
            >
              {l}
            </button>
          ))}
        </div>
      </Section>

      {/* PIN lock */}
      <Section icon="🔐" title="PIN lock" description="Server-side secured 4-digit PIN protection">
        <div className="flex items-center justify-between rounded-xl border border-[var(--line)] bg-[var(--card-2)] px-4 py-3.5">
          <div>
            <p className="text-[13.5px] font-semibold">
              PIN lock is{" "}
              <span className={status.pinEnabled ? "text-[var(--sage-deep)]" : "text-[var(--danger)]"}>
                {status.pinEnabled ? "ON" : "OFF"}
              </span>
            </p>
            <p className="text-[11.5px] text-[var(--muted)]">
              {status.pinEnabled
                ? "The app asks for your PIN before showing any data."
                : "Anyone with this URL can open the app. Enable a PIN to protect your data."}
            </p>
          </div>
          <div className="flex gap-2">
            {!status.pinEnabled ? (
              <button className="btn btn-primary" onClick={() => { setPin1(""); setPin2(""); setPinModal("setup"); }}>
                Set up PIN
              </button>
            ) : (
              <>
                <button className="btn btn-ghost" onClick={() => { setPin1(""); setPin2(""); setPinErr(""); setPinModal("change"); }}>
                  Change PIN
                </button>
                <button className="btn btn-danger" onClick={() => { setPin1(""); setPinModal("disable"); }}>
                  Disable
                </button>
              </>
            )}
          </div>
        </div>

        <Field label="Auto-lock after inactivity" className="mt-4">
          <div className="flex flex-wrap gap-2">
            {[1, 5, 15, 30, 60].map((m) => (
              <button
                key={m}
                onClick={() => void patch({ autoLockMinutes: m }, `Auto-lock set to ${m} min`)}
                disabled={busy}
                className={cn("btn", status.autoLockMinutes === m ? "btn-soft" : "btn-ghost")}
              >
                {m} min
              </button>
            ))}
          </div>
        </Field>

        <div className="mt-4 flex gap-2">
          <button className="btn btn-ghost" onClick={() => void lockNow()}>
            🔒 Lock website now
          </button>
        </div>
      </Section>

      {/* notifications */}
      <Section icon="🔔" title="Notifications & reminders" description="Control in-app alerts">
        <Toggle
          label="Notifications"
          hint="Deadline alerts, habit reminders and event nudges"
          checked={status.notifications}
          onChange={(v) => void patch({ notifications: v }, "Updated")}
          disabled={busy}
        />
        <Toggle
          label="Reminders"
          hint="Show reminders for scheduled events"
          checked={status.reminders}
          onChange={(v) => void patch({ reminders: v }, "Updated")}
          disabled={busy}
        />
      </Section>

      {/* data */}
      <Section icon="💾" title="Data backup & export" description="Your data belongs to you">
        <div className="grid gap-3 sm:grid-cols-2">
          <button className="card p-4 text-left transition hover:border-[var(--lavender-deep)]" onClick={() => void exportJson()}>
            <p className="text-[13.5px] font-semibold">⬇️ Full JSON backup</p>
            <p className="mt-1 text-[11.5px] text-[var(--muted)]">Everything: habits, tasks, diary, money, rules, profile</p>
          </button>
          <div className="card p-4">
            <p className="text-[13.5px] font-semibold">⬇️ Export CSV</p>
            <div className="mt-2 flex gap-2">
              <Select value={csvEntity} onChange={(e) => setCsvEntity(e.target.value)} className="text-xs">
                {CSV_ENTITIES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </Select>
              <button className="btn btn-soft shrink-0 py-1.5" onClick={() => void exportCsv()}>Download</button>
            </div>
          </div>
        </div>

        <div className="mt-3 rounded-xl border border-dashed border-[var(--line)] p-4 text-center">
          <p className="text-[13px] font-semibold">♻️ Restore from backup</p>
          <p className="mt-0.5 text-[11.5px] text-[var(--muted)]">
            Replaces current data with a previously exported JSON file
          </p>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => void importFile(e.target.files?.[0])}
          />
          <button className="btn btn-ghost mt-3" disabled={importing} onClick={() => fileRef.current?.click()}>
            {importing ? "Restoring…" : "Choose backup file…"}
          </button>
        </div>
      </Section>

      {/* about */}
      <Section icon="ℹ️" title="About" description="P Life OS">
        <div className="flex items-center gap-3">
          <Logo size={44} />
          <div>
            <p className="text-[13.5px] font-semibold">P Life OS</p>
            <p className="text-[11.5px] text-[var(--muted)]">
              Personal life management · habits, tasks, calendar, workouts, diary, money & rules
            </p>
          </div>
        </div>
      </Section>

      {/* pin modal */}
      <Modal
        open={!!pinModal}
        onClose={() => setPinModal(null)}
        title={pinModal === "setup" ? "Set up PIN lock" : pinModal === "change" ? "Change PIN" : "Disable PIN lock"}
      >
        <div className="space-y-4">
          <p className="text-[12.5px] text-[var(--muted)]">
            {pinModal === "setup"
              ? "Choose a 4-digit PIN. It's hashed with scrypt on the server — never stored in plain text."
              : pinModal === "change"
                ? "Enter your current PIN, then the new one."
                : "Enter your current PIN to turn off the lock."}
          </p>

          {pinModal === "change" && (
            <Field label="Current PIN">
              <Input
                type="password"
                inputMode="numeric"
                maxLength={4}
                value={pin2}
                onChange={(e) => setPin2(e.target.value.replace(/\D/g, ""))}
                placeholder="••••"
                className="text-center text-2xl tracking-[0.5em]"
              />
            </Field>
          )}
          {pinModal !== "disable" && (
            <>
              <Field label={pinModal === "setup" ? "New PIN" : "New PIN"}>
                <Input
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  value={pin1}
                  onChange={(e) => setPin1(e.target.value.replace(/\D/g, ""))}
                  placeholder="••••"
                  className="text-center text-2xl tracking-[0.5em]"
                />
              </Field>
              {pinModal === "setup" && (
                <Field label="Confirm PIN">
                  <Input
                    type="password"
                    inputMode="numeric"
                    maxLength={4}
                    value={pin2}
                    onChange={(e) => setPin2(e.target.value.replace(/\D/g, ""))}
                    placeholder="••••"
                    className="text-center text-2xl tracking-[0.5em]"
                  />
                </Field>
              )}
            </>
          )}
          {pinModal === "disable" && (
            <Field label="Current PIN">
              <Input
                type="password"
                inputMode="numeric"
                maxLength={4}
                value={pin1}
                onChange={(e) => setPin1(e.target.value.replace(/\D/g, ""))}
                placeholder="••••"
                className="text-center text-2xl tracking-[0.5em]"
              />
            </Field>
          )}

          {pinErr && <p className="text-[12px] font-medium text-[var(--danger)]">{pinErr}</p>}

          <div className="flex justify-end gap-2">
            <button className="btn btn-ghost" onClick={() => setPinModal(null)}>Cancel</button>
            <button className="btn btn-primary" onClick={() => void submitPin()} disabled={busy}>
              {busy ? "Working…" : pinModal === "setup" ? "Enable PIN" : pinModal === "change" ? "Change PIN" : "Disable"}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

function Section({
  icon,
  title,
  description,
  children,
}: {
  icon: string;
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <div className="card p-5">
      <div className="mb-4 flex items-center gap-2.5">
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--card-2)] text-base">{icon}</span>
        <div>
          <h2 className="text-[14.5px] font-semibold tracking-tight">{title}</h2>
          <p className="text-[11.5px] text-[var(--muted)]">{description}</p>
        </div>
      </div>
      {children}
    </div>
  );
}

function Toggle({
  label,
  hint,
  checked,
  onChange,
  disabled,
}: {
  label: string;
  hint: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <div className="flex items-center justify-between py-2.5">
      <div>
        <p className="text-[13.5px] font-medium">{label}</p>
        <p className="text-[11.5px] text-[var(--muted)]">{hint}</p>
      </div>
      <button
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className="relative h-6 w-11 shrink-0 rounded-full transition-colors disabled:opacity-50"
        style={{ background: checked ? "var(--sage-deep)" : "var(--line)" }}
      >
        <span
          className="absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all"
          style={{ left: checked ? 22 : 2 }}
        />
      </button>
    </div>
  );
}
