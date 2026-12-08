"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import type { DiaryEntry } from "@/lib/db/schema";
import { api, addDays, cn, formatDate, todayStr, relDay, parseDate, monthName } from "@/lib/client";
import { EmptyState, Field, Input, Modal, PageLoader, Select, Textarea, toast, useConfirm, COLOR_VAR } from "@/components/ui";

const MOODS: Array<{ id: string; label: string; emoji: string }> = [
  { id: "happy", label: "Happy", emoji: "😄" },
  { id: "excited", label: "Excited", emoji: "🤩" },
  { id: "motivated", label: "Motivated", emoji: "🔥" },
  { id: "normal", label: "Normal", emoji: "🙂" },
  { id: "sad", label: "Sad", emoji: "😢" },
  { id: "stressed", label: "Stressed", emoji: "😰" },
  { id: "tired", label: "Tired", emoji: "😴" },
];
const TYPES = [
  ["daily", "Daily Diary"],
  ["weekly", "Weekly Reflection"],
  ["monthly", "Monthly Reflection"],
  ["yearly", "Yearly Reflection"],
];
const TYPE_LABEL: Record<string, string> = Object.fromEntries(TYPES);
const moodOf = (id: string) => MOODS.find((m) => m.id === id) || MOODS[3];

const pad = (n: number) => String(n).padStart(2, "0");
const key = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

type Draft = {
  id?: string;
  date: string;
  type: string;
  title: string;
  content: string;
  mood: string;
  tags: string;
  image: string | null;
};

const emptyDraft = (date: string, type = "daily"): Draft => ({
  date,
  type,
  title: "",
  content: "",
  mood: "normal",
  tags: "",
  image: null,
});

export default function DiaryPage() {
  const [entries, setEntries] = useState<DiaryEntry[] | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [search, setSearch] = useState("");
  const [fType, setFType] = useState("all");
  const [fMood, setFMood] = useState("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [showListMobile, setShowListMobile] = useState(false);
  const { confirm, node } = useConfirm();
  const today = todayStr();

  const load = useCallback(async () => {
    try {
      const d = await api<{ items: DiaryEntry[] }>("/api/r/diary");
      setEntries(d.items);
    } catch (e: any) {
      toast(e.message || "Failed to load diary", "error");
      setEntries([]);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    if (p.get("new") === "1") setDraft(emptyDraft(todayStr()));
  }, []);

  const filtered = useMemo(() => {
    let list = entries || [];
    if (fType !== "all") list = list.filter((e) => e.type === fType);
    if (fMood !== "all") list = list.filter((e) => e.mood === fMood);
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter(
        (e) => e.title.toLowerCase().includes(q) || e.content.toLowerCase().includes(q) || (e.tags || []).some((t) => t.toLowerCase().includes(q))
      );
    }
    return list;
  }, [entries, fType, fMood, search]);

  const selected = entries?.find((e) => e.id === selectedId) || null;

  const openEntry = (e: DiaryEntry) => {
    setSelectedId(e.id);
    setDraft({
      id: e.id,
      date: e.date,
      type: e.type,
      title: e.title,
      content: e.content,
      mood: e.mood,
      tags: (e.tags || []).join(", "),
      image: e.image || null,
    });
    setShowListMobile(false);
  };

  const newEntry = (type = "daily", date = today) => {
    setSelectedId(null);
    setDraft(emptyDraft(date, type));
  };

  const save = async () => {
    if (!draft) return;
    if (!draft.content.trim() && !draft.title.trim()) return toast("Write something first ✍️", "error");
    setBusy(true);
    try {
      const body = {
        date: draft.date,
        type: draft.type,
        title: draft.title,
        content: draft.content,
        mood: draft.mood,
        tags: draft.tags.split(",").map((t) => t.trim()).filter(Boolean),
        image: draft.image,
      };
      if (draft.id) {
        const res = await api<{ item: DiaryEntry }>(`/api/r/diary/${draft.id}`, { method: "PATCH", body });
        setSelectedId(res.item.id);
        toast("Entry saved");
      } else {
        const res = await api<{ item: DiaryEntry }>("/api/r/diary", { method: "POST", body });
        setSelectedId(res.item.id);
        setDraft((d) => (d ? { ...d, id: res.item.id } : d));
        toast("Entry saved");
      }
      await load();
    } catch (e: any) {
      toast(e.message || "Could not save", "error");
    } finally {
      setBusy(false);
    }
  };

  const remove = (id: string) => {
    confirm("This diary entry will be permanently deleted.", async () => {
      try {
        await api(`/api/r/diary/${id}`, { method: "DELETE" });
        toast("Entry deleted");
        setSelectedId(null);
        setDraft(null);
        await load();
      } catch (e: any) {
        toast(e.message || "Could not delete", "error");
      }
    });
  };

  const onImage = (file: File | undefined) => {
    if (!file) return;
    if (file.size > 1_400_000) return toast("Image too large — max ~1 MB", "error");
    const reader = new FileReader();
    reader.onload = () => setDraft((d) => (d ? { ...d, image: String(reader.result) } : d));
    reader.readAsDataURL(file);
  };

  if (entries === null) return <PageLoader label="Opening your diary…" />;

  return (
    <div className="space-y-5">
      {node}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">My Diary</h1>
          <p className="text-[13px] text-[var(--muted)]">{entries.length} entr{entries.length === 1 ? "y" : "ies"} · your private space</p>
        </div>
        <div className="flex gap-2">
          {TYPES.map(([t, label]) => (
            <button key={t} className="btn btn-ghost py-1.5" onClick={() => newEntry(t)}>
              + {label.split(" ")[0]}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-[320px_1fr]">
        {/* ── list column ── */}
        <div className={cn("space-y-3", showListMobile ? "block" : "hidden lg:block")}>
          <div className="card space-y-2.5 p-3.5">
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search entries…" />
            <div className="flex gap-2">
              <Select value={fType} onChange={(e) => setFType(e.target.value)} className="text-xs">
                <option value="all">All types</option>
                {TYPES.map(([t, l]) => <option key={t} value={t}>{l}</option>)}
              </Select>
              <Select value={fMood} onChange={(e) => setFMood(e.target.value)} className="text-xs">
                <option value="all">All moods</option>
                {MOODS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
              </Select>
            </div>
          </div>

          <div className="max-h-[62vh] space-y-2 overflow-y-auto pr-1">
            {filtered.length === 0 ? (
              <div className="card p-4">
                <EmptyState title="No entries found" hint="Try different filters, or write a new entry." />
              </div>
            ) : (
              filtered.map((e) => (
                <button
                  key={e.id}
                  onClick={() => openEntry(e)}
                  className={cn(
                    "card w-full p-3.5 text-left transition",
                    selectedId === e.id ? "border-[var(--lavender-deep)] ring-1 ring-[var(--lavender-deep)]" : "hover:border-[var(--lavender)]"
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="chip bg-[var(--lavender)] text-[var(--lavender-deep)]">{TYPE_LABEL[e.type] || e.type}</span>
                    <span className="text-[11px] text-[var(--muted)]">{relDay(e.date)}</span>
                  </div>
                  <p className="mt-1.5 truncate text-[13.5px] font-semibold">{e.title || "Untitled entry"}</p>
                  <p className="mt-0.5 line-clamp-2 text-[11.5px] leading-snug text-[var(--muted)]">{e.content.slice(0, 110) || "—"}</p>
                  <div className="mt-1.5 flex items-center gap-2 text-[11px] text-[var(--muted)]">
                    <span>{moodOf(e.mood).emoji} {moodOf(e.mood).label}</span>
                    {(e.tags || []).slice(0, 3).map((t) => (
                      <span key={t} className="chip bg-[var(--card-2)] text-[var(--muted)]">#{t}</span>
                    ))}
                  </div>
                </button>
              ))
            )}
          </div>
        </div>

        {/* ── editor column ── */}
        <div className={cn(showListMobile ? "hidden lg:block" : "block")}>
          {!draft ? (
            <div className="card flex min-h-[420px] flex-col items-center justify-center p-8 text-center">
              <span className="text-4xl">📖</span>
              <h2 className="mt-3 text-base font-semibold">Your journal awaits</h2>
              <p className="mt-1 max-w-sm text-[13px] text-[var(--muted)]">
                Write about your day, reflect on your week, or capture a milestone. Everything stays private and saved.
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-2">
                <button className="btn btn-primary" onClick={() => newEntry("daily")}>Write today's entry</button>
                <button className="btn btn-ghost" onClick={() => newEntry("weekly")}>Weekly reflection</button>
              </div>
            </div>
          ) : (
            <div className="card p-5">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div className="flex gap-2">
                  <button className="btn btn-ghost py-1.5 lg:hidden" onClick={() => setShowListMobile(true)}>← Entries</button>
                  <Select value={draft.type} onChange={(e) => setDraft({ ...draft, type: e.target.value })} className="w-auto py-1.5 text-xs">
                    {TYPES.map(([t, l]) => <option key={t} value={t}>{l}</option>)}
                  </Select>
                  <Input type="date" value={draft.date} onChange={(e) => setDraft({ ...draft, date: e.target.value })} className="w-auto py-1.5 text-xs" />
                </div>
                <div className="flex items-center gap-2">
                  {draft.id && (
                    <button className="btn btn-danger py-1.5" onClick={() => remove(draft.id!)}>Delete</button>
                  )}
                  <button className="btn btn-primary py-1.5" onClick={() => void save()} disabled={busy}>
                    {busy ? "Saving…" : draft.id ? "Save entry" : "Save"}
                  </button>
                </div>
              </div>

              <Input
                value={draft.title}
                onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                placeholder="Entry title…"
                className="mb-3 border-0 bg-transparent px-0 pb-1 pt-0 text-xl font-semibold shadow-none focus:ring-0"
              />

              {/* mood */}
              <div className="mb-3 flex flex-wrap gap-1.5">
                {MOODS.map((m) => (
                  <button
                    key={m.id}
                    onClick={() => setDraft({ ...draft, mood: m.id })}
                    className={cn(
                      "rounded-full border px-2.5 py-1 text-[12px] font-medium transition",
                      draft.mood === m.id
                        ? "border-[var(--lavender-deep)] bg-[var(--lavender)] text-[var(--lavender-deep)]"
                        : "border-[var(--line)] text-[var(--muted)] hover:border-[var(--lavender)]"
                    )}
                  >
                    {m.emoji} {m.label}
                  </button>
                ))}
              </div>

              <Textarea
                value={draft.content}
                onChange={(e) => setDraft({ ...draft, content: e.target.value })}
                placeholder="Dear diary…"
                className="min-h-[260px] text-[14.5px] leading-relaxed"
              />

              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <Field label="Tags (comma separated)">
                  <Input value={draft.tags} onChange={(e) => setDraft({ ...draft, tags: e.target.value })} placeholder="college, growth, fitness" />
                </Field>
                <Field label="Photo (optional)">
                  <div className="flex items-center gap-2">
                    <label className="btn btn-ghost cursor-pointer">
                      📷 {draft.image ? "Replace" : "Attach image"}
                      <input type="file" accept="image/*" className="hidden" onChange={(e) => onImage(e.target.files?.[0])} />
                    </label>
                    {draft.image && (
                      <button className="btn btn-ghost" onClick={() => setDraft({ ...draft, image: null })}>Remove</button>
                    )}
                  </div>
                </Field>
              </div>

              {draft.image && (
                <img src={draft.image} alt="Attachment" className="mt-3 max-h-56 rounded-xl border border-[var(--line)] object-cover" />
              )}

              <p className="mt-3 text-right text-[11px] text-[var(--muted)]">
                {draft.content.length} characters · saved to your private account
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
