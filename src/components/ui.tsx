"use client";

import React, { useEffect, useState, useCallback } from "react";
import { cn } from "@/lib/client";

/* ─────────────────────── Logo ─────────────────────── */

export function Logo({ size = 40, className }: { size?: number; className?: string }) {
  return (
    <span
      className={cn("inline-flex items-center justify-center rounded-full bg-white shadow-[0_2px_8px_rgba(30,28,24,0.10)]", className)}
      style={{ width: size, height: size, border: "1px solid rgba(30,28,24,0.08)" }}
      aria-label="P Life OS"
    >
      <svg viewBox="0 0 64 64" width={size * 0.62} height={size * 0.62} fill="#26262b" fillRule="evenodd">
        <path d="M20 16 H36 a11 11 0 0 1 0 22 H28 V48 H20 Z M28 22 V32 H36 a5 5 0 0 0 0-10 Z" />
      </svg>
    </span>
  );
}

/* ─────────────────────── Toasts ─────────────────────── */

type ToastItem = { id: number; message: string; kind: "success" | "error" | "info" };
let toastId = 0;

export function toast(message: string, kind: ToastItem["kind"] = "success") {
  window.dispatchEvent(new CustomEvent("plos-toast", { detail: { id: ++toastId, message, kind } }));
}

export function ToastHost() {
  const [items, setItems] = useState<ToastItem[]>([]);
  useEffect(() => {
    const handler = (e: Event) => {
      const item = (e as CustomEvent<ToastItem>).detail;
      setItems((prev) => [...prev, item]);
      setTimeout(() => setItems((prev) => prev.filter((i) => i.id !== item.id)), 3200);
    };
    window.addEventListener("plos-toast", handler);
    return () => window.removeEventListener("plos-toast", handler);
  }, []);
  if (items.length === 0) return null;
  return (
    <div className="fixed bottom-5 left-1/2 z-[100] flex -translate-x-1/2 flex-col items-center gap-2">
      {items.map((t) => (
        <div
          key={t.id}
          className={cn(
            "animate-in rounded-xl px-4 py-2.5 text-sm font-medium shadow-lg",
            t.kind === "success" && "bg-[var(--ink)] text-[var(--card)]",
            t.kind === "error" && "bg-[var(--danger)] text-white",
            t.kind === "info" && "bg-[var(--lavender)] text-[var(--lavender-deep)]"
          )}
        >
          {t.message}
        </div>
      ))}
    </div>
  );
}

/* ─────────────────────── Modal ─────────────────────── */

export function Modal({
  open,
  onClose,
  title,
  children,
  wide = false,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  wide?: boolean;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center p-4"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="absolute inset-0 bg-black/35 backdrop-blur-[2px]" />
      <div
        className={cn(
          "card animate-in relative max-h-[88vh] w-full overflow-y-auto p-5 sm:p-6",
          wide ? "max-w-3xl" : "max-w-lg"
        )}
        role="dialog"
        aria-modal="true"
      >
        <div className="mb-4 flex items-center justify-between gap-4">
          <h2 className="text-base font-semibold tracking-tight">{title}</h2>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-[var(--muted)] transition hover:bg-[var(--card-2)] hover:text-[var(--ink)]"
            aria-label="Close"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

/* ─────────────────────── form bits ─────────────────────── */

export function Field({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={className}>
      <label className="label">{label}</label>
      {children}
    </div>
  );
}

export function Input(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={cn("input", props.className)} />;
}

export function Textarea(props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...props} className={cn("input min-h-[96px] resize-y leading-relaxed", props.className)} />;
}

export function Select(props: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} className={cn("input appearance-none pr-8", props.className)} />;
}

export function EmptyState({ title, hint, action }: { title: string; hint?: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--line)] px-6 py-12 text-center">
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--lavender)] text-[var(--lavender-deep)]">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 5v14M5 12h14" />
        </svg>
      </div>
      <p className="text-sm font-semibold">{title}</p>
      {hint && <p className="mt-1 max-w-xs text-xs text-[var(--muted)]">{hint}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Spinner({ className }: { className?: string }) {
  return (
    <span
      className={cn("inline-block h-4 w-4 animate-spin rounded-full border-2 border-[var(--line)] border-t-[var(--ink)]", className)}
      aria-label="Loading"
    />
  );
}

export function PageLoader({ label = "Loading…" }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-3 py-24 text-sm text-[var(--muted)]">
      <Spinner />
      {label}
    </div>
  );
}

/* ─────────────────────── progress ─────────────────────── */

export function ProgressBar({ value, color = "lavender", height = 8 }: { value: number; color?: string; height?: number }) {
  const v = Math.max(0, Math.min(100, value));
  return (
    <div className="w-full overflow-hidden rounded-full bg-[var(--card-2)]" style={{ height }}>
      <div
        className="h-full rounded-full transition-[width] duration-500 ease-out"
        style={{ width: `${v}%`, background: `var(--${color}-deep, var(--lavender-deep))` }}
      />
    </div>
  );
}

export function ProgressRing({
  value,
  size = 64,
  stroke = 7,
  color = "var(--lavender-deep)",
  label,
  sub,
}: {
  value: number;
  size?: number;
  stroke?: number;
  color?: string;
  label?: React.ReactNode;
  sub?: string;
}) {
  const v = Math.max(0, Math.min(100, value));
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--card-2)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c - (c * v) / 100}
          className="transition-[stroke-dashoffset] duration-600 ease-out"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center leading-none">
        <span className="font-semibold" style={{ fontSize: size * 0.24 }}>
          {label ?? `${v}%`}
        </span>
        {sub && (
          <span className="mt-0.5 text-[9px] font-medium text-[var(--muted)]" style={{ fontSize: Math.max(8, size * 0.13) }}>
            {sub}
          </span>
        )}
      </div>
    </div>
  );
}

/* ─────────────────────── chips / badges ─────────────────────── */

export const PRIORITY_STYLES: Record<string, string> = {
  high: "bg-[var(--danger-soft)] text-[var(--danger)]",
  medium: "bg-[var(--amber-soft)] text-[var(--amber)]",
  low: "bg-[var(--blue)] text-[var(--blue-deep)]",
};

export const PRIORITY_LABEL: Record<string, string> = { high: "High", medium: "Medium", low: "Low" };

export function PriorityBadge({ priority }: { priority: string }) {
  return <span className={cn("chip", PRIORITY_STYLES[priority] || PRIORITY_STYLES.medium)}>{PRIORITY_LABEL[priority] || priority}</span>;
}

export const STATUS_LABEL: Record<string, string> = {
  not_started: "Not Started",
  in_progress: "In Progress",
  completed: "Completed",
};

export function StatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    not_started: "bg-[var(--card-2)] text-[var(--muted)] border border-[var(--line)]",
    in_progress: "bg-[var(--blue)] text-[var(--blue-deep)]",
    completed: "bg-[var(--sage)] text-[var(--sage-deep)]",
  };
  return <span className={cn("chip", styles[status] || styles.not_started)}>{STATUS_LABEL[status] || status}</span>;
}

export const COLOR_VAR: Record<string, { bg: string; deep: string }> = {
  lavender: { bg: "var(--lavender)", deep: "var(--lavender-deep)" },
  pink: { bg: "var(--pink)", deep: "var(--pink-deep)" },
  sage: { bg: "var(--sage)", deep: "var(--sage-deep)" },
  blue: { bg: "var(--blue)", deep: "var(--blue-deep)" },
  beige: { bg: "var(--beige)", deep: "var(--beige-deep)" },
};

/* ─────────────────────── checkbox ─────────────────────── */

export function Check({
  checked,
  onChange,
  color = "var(--sage-deep)",
  size = 22,
  disabled,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  color?: string;
  size?: number;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="group inline-flex shrink-0 items-center justify-center rounded-lg border transition-all duration-150 disabled:opacity-50"
      style={{
        width: size,
        height: size,
        borderColor: checked ? color : "var(--line)",
        background: checked ? color : "transparent",
      }}
    >
      <svg
        width={size * 0.55}
        height={size * 0.55}
        viewBox="0 0 24 24"
        fill="none"
        stroke="white"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        style={{ opacity: checked ? 1 : 0, transform: checked ? "scale(1)" : "scale(0.6)", transition: "all 0.15s" }}
      >
        <path d="M20 6 9 17l-5-5" />
      </svg>
    </button>
  );
}

/* ─────────────────────── confirm ─────────────────────── */

export function useConfirm() {
  const [state, setState] = useState<{ message: string; onYes: () => void } | null>(null);
  const confirm = useCallback((message: string, onYes: () => void) => setState({ message, onYes }), []);
  const node = state ? (
    <Modal open onClose={() => setState(null)} title="Are you sure?">
      <p className="text-sm text-[var(--muted)]">{state.message}</p>
      <div className="mt-5 flex justify-end gap-2">
        <button className="btn btn-ghost" onClick={() => setState(null)}>
          Cancel
        </button>
        <button
          className="btn btn-danger"
          onClick={() => {
            state.onYes();
            setState(null);
          }}
        >
          Delete
        </button>
      </div>
    </Modal>
  ) : null;
  return { confirm, node };
}
