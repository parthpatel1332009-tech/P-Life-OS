"use client";

import { useEffect, useState } from "react";

const MAX_AUTO_RETRIES = 3;
const RETRY_KEY = "plosInitRetries";

/**
 * Initialization failure screen: shows a classified, actionable message,
 * retries automatically at most MAX_AUTO_RETRIES times (never an infinite
 * loop), and offers a manual Retry button that really re-runs initialization.
 */
export default function InitError({ message, code }: { message: string; code?: string }) {
  const [attempt, setAttempt] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    let n = 0;
    try {
      n = Number(sessionStorage.getItem(RETRY_KEY) || "0");
    } catch {
      n = 0;
    }
    setAttempt(n);
    if (n >= MAX_AUTO_RETRIES) {
      setPaused(true);
      return;
    }
    const timer = setTimeout(() => {
      try {
        sessionStorage.setItem(RETRY_KEY, String(n + 1));
      } catch {
        /* ignore */
      }
      window.location.reload();
    }, 2500);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[var(--app)] px-6 text-center">
      <div className="card w-full max-w-lg !p-6 text-left">
        <p className="text-sm font-semibold text-[var(--ink)]">We couldn&apos;t start your personal space</p>
        <p className="mt-2 text-sm leading-relaxed text-[var(--muted)]">{message}</p>
        {code ? (
          <p className="mt-2 font-mono text-xs text-[var(--muted)] opacity-70">Technical detail: {code}</p>
        ) : null}
        <div className="mt-4 flex items-center gap-3">
          <button className="btn btn-primary" onClick={() => window.location.reload()}>
            Retry now
          </button>
          <span className="text-xs text-[var(--muted)]">
            {paused
              ? `Automatic retries paused after ${MAX_AUTO_RETRIES} attempts.`
              : attempt > 0
                ? `Retrying automatically… (attempt ${attempt + 1} of ${MAX_AUTO_RETRIES})`
                : "Retrying automatically in a few seconds…"}
          </span>
        </div>
      </div>
      <p className="text-xs text-[var(--muted)]">
        The full error is written to the server logs (Vercel → Project → Logs).
      </p>
    </div>
  );
}
