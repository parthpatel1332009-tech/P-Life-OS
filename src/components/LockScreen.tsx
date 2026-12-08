"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Logo } from "./ui";
import { api } from "@/lib/client";

type Status = {
  pinEnabled: boolean;
  pinSet: boolean;
  authenticated: boolean;
  lockedFor: number;
  autoLockMinutes: number;
  displayName: string;
};

export default function LockScreen() {
  const [status, setStatus] = useState<Status | null>(null);
  const [phase, setPhase] = useState<"enter" | "confirm" | "create">("enter");
  const [pin, setPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [error, setError] = useState("");
  const [attemptsLeft, setAttemptsLeft] = useState<number | null>(null);
  const [countdown, setCountdown] = useState(0);
  const [busy, setBusy] = useState(false);
  const shakeRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    try {
      const s = await api<Status>("/api/auth/status");
      setStatus(s);
      setCountdown(s.lockedFor || 0);
      if (!s.pinSet) setPhase("create");
    } catch {
      setError("Could not reach the server. Please retry.");
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (countdown <= 0) return;
    const t = setInterval(() => setCountdown((c) => Math.max(0, c - 1)), 1000);
    return () => clearInterval(t);
  }, [countdown]);

  const shake = () => {
    shakeRef.current?.classList.remove("shake");
    void shakeRef.current?.offsetWidth;
    shakeRef.current?.classList.add("shake");
  };

  const submit = useCallback(async () => {
    if (busy || countdown > 0) return;
    if (phase === "create") {
      if (!/^\d{4}$/.test(pin)) {
        setError("Enter a 4-digit PIN");
        shake();
        return;
      }
      setPhase("confirm");
      setConfirmPin("");
      setError("");
      return;
    }
    if (phase === "confirm") {
      if (pin !== confirmPin) {
        setError("PINs do not match — try again");
        setPin("");
        setConfirmPin("");
        setPhase("create");
        shake();
        return;
      }
      setBusy(true);
      try {
        await api("/api/auth/setup", { method: "POST", body: { pin } });
        window.location.reload();
      } catch (e: any) {
        setError(e.message || "Could not set PIN");
        setPin("");
        setConfirmPin("");
        setPhase("create");
        shake();
      } finally {
        setBusy(false);
      }
      return;
    }

    // unlock
    if (!/^\d{4}$/.test(pin)) {
      setError("Enter your 4-digit PIN");
      shake();
      return;
    }
    setBusy(true);
    try {
      await api("/api/auth/unlock", { method: "POST", body: { pin } });
      window.location.reload();
    } catch (e: any) {
      const data = e.data || {};
      setError(e.message || "Incorrect PIN");
      setAttemptsLeft(typeof data.attemptsLeft === "number" ? data.attemptsLeft : null);
      if (typeof data.lockedFor === "number" && data.lockedFor > 0) setCountdown(data.lockedFor);
      setPin("");
      shake();
    } finally {
      setBusy(false);
    }
  }, [busy, countdown, phase, pin, confirmPin]);

  const press = (d: string) => {
    if (countdown > 0 || busy) return;
    setError("");
    if (phase === "confirm") {
      if (confirmPin.length < 4) setConfirmPin((p) => p + d);
    } else if (pin.length < 4) {
      setPin((p) => p + d);
    }
    if ((phase === "confirm" ? confirmPin : pin).length === 3) {
      // auto-submit when the 4th digit lands
      setTimeout(() => {
        if (phase === "confirm") setConfirmPin((p) => p); // handled in effect below
      }, 0);
    }
  };

  const del = () => {
    if (countdown > 0 || busy) return;
    setError("");
    if (phase === "confirm") setConfirmPin((p) => p.slice(0, -1));
    else setPin((p) => p.slice(0, -1));
  };

  // auto-submit on 4 digits
  useEffect(() => {
    if (countdown > 0 || busy) return;
    if (phase === "enter" && pin.length === 4) void submit();
    if (phase === "confirm" && confirmPin.length === 4) void submit();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pin, confirmPin, phase]);

  // keyboard support
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) press(e.key);
      else if (e.key === "Backspace") del();
      else if (e.key === "Enter") void submit();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, pin, confirmPin, countdown, busy]);

  const shown = phase === "confirm" ? confirmPin : pin;
  const locked = countdown > 0;

  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--app)] p-4">
      <div ref={shakeRef} className="card w-full max-w-[380px] px-7 py-8 text-center">
        <div className="mb-4 flex justify-center">
          <Logo size={64} />
        </div>
        <h1 className="text-lg font-semibold tracking-tight">P Life OS</h1>
        <p className="mt-1 text-[13px] text-[var(--muted)]">
          {phase === "create"
            ? "Create your 4-digit PIN to protect your life data"
            : phase === "confirm"
              ? "Confirm your new PIN"
              : "Enter your PIN to unlock"}
        </p>

        {/* PIN dots */}
        <div className="my-6 flex justify-center gap-3.5" aria-label="PIN entry">
          {[0, 1, 2, 3].map((i) => (
            <span
              key={i}
              className="h-3.5 w-3.5 rounded-full border-2 transition-all duration-150"
              style={{
                borderColor: error ? "var(--danger)" : "var(--line)",
                background: i < shown.length ? (error ? "var(--danger)" : "var(--ink)") : "transparent",
                transform: i < shown.length ? "scale(1.1)" : "scale(1)",
              }}
            />
          ))}
        </div>

        {error && <p className="mb-1 text-xs font-medium text-[var(--danger)]">{error}</p>}
        {!error && attemptsLeft !== null && attemptsLeft > 0 && (
          <p className="mb-1 text-xs text-[var(--muted)]">{attemptsLeft} attempt{attemptsLeft === 1 ? "" : "s"} left</p>
        )}
        {locked && (
          <p className="mb-1 text-xs font-medium text-[var(--danger)]">
            Too many attempts — locked for {countdown}s
          </p>
        )}
        {!error && !locked && (
          <p className="mb-1 text-xs text-[var(--muted)]">
            {phase === "confirm" ? "Re-enter the same 4 digits" : `Auto-locks after ${status?.autoLockMinutes ?? 15} min of inactivity`}
          </p>
        )}

        {/* keypad */}
        <div className="mx-auto mt-4 grid max-w-[260px] grid-cols-3 gap-2.5">
          {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
            <button
              key={d}
              onClick={() => press(d)}
              disabled={locked || busy}
              className="rounded-2xl border border-[var(--line)] bg-[var(--card-2)] py-3.5 text-lg font-semibold transition hover:bg-[var(--lavender)] hover:text-[var(--lavender-deep)] active:scale-95 disabled:opacity-40"
            >
              {d}
            </button>
          ))}
          <button
            onClick={del}
            disabled={locked || busy}
            className="rounded-2xl border border-[var(--line)] bg-[var(--card-2)] py-3.5 text-[var(--muted)] transition hover:bg-[var(--danger-soft)] hover:text-[var(--danger)] active:scale-95 disabled:opacity-40"
            aria-label="Delete"
          >
            <svg className="mx-auto" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d="M21 4H8l-7 8 7 8h13a1 1 0 0 0 1-1V5a1 1 0 0 0-1-1z" />
              <path d="m18 9-6 6M12 9l6 6" />
            </svg>
          </button>
          <button
            onClick={() => press("0")}
            disabled={locked || busy}
            className="rounded-2xl border border-[var(--line)] bg-[var(--card-2)] py-3.5 text-lg font-semibold transition hover:bg-[var(--lavender)] hover:text-[var(--lavender-deep)] active:scale-95 disabled:opacity-40"
          >
            0
          </button>
          <button
            onClick={del}
            disabled={locked || busy}
            className="rounded-2xl border border-[var(--line)] bg-[var(--card-2)] py-3.5 text-[var(--muted)] transition hover:bg-[var(--card-2)] hover:text-[var(--ink)] active:scale-95 disabled:opacity-40"
            aria-label="Clear"
          >
            <svg className="mx-auto" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d="M3 12a9 9 0 1 0 3-6.7" />
              <path d="M3 4v5h5" />
            </svg>
          </button>
        </div>

        <button
          onClick={() => void submit()}
          disabled={locked || busy}
          className="btn btn-primary mt-5 w-full py-3"
        >
          {busy ? "Please wait…" : phase === "create" ? "Continue" : phase === "confirm" ? "Create PIN" : "Unlock"}
        </button>

        {status?.pinSet && phase === "enter" && (
          <p className="mt-4 text-[11px] text-[var(--muted)]">
            Forgot PIN? Reset it by deleting <code className="font-mono">.data/</code> locally, or ask the owner.
          </p>
        )}
      </div>
    </div>
  );
}
