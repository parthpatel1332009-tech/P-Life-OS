"use client";

import React, { useCallback, useEffect, useState } from "react";
import type { Profile } from "@/lib/db/schema";
import { api, formatDate, todayStr } from "@/lib/client";
import { Field, Input, Logo, PageLoader, Textarea, toast } from "@/components/ui";

const FIELDS: Array<{ key: keyof Profile; label: string; placeholder: string; wide?: boolean }> = [
  { key: "fullName", label: "Full name", placeholder: "Your full name" },
  { key: "dob", label: "Date of birth", placeholder: "" },
  { key: "education", label: "Education", placeholder: "e.g. Bachelor of Technology" },
  { key: "college", label: "College", placeholder: "e.g. Gujarat Technological University" },
  { key: "branch", label: "Branch", placeholder: "e.g. Computer Engineering" },
  { key: "skills", label: "Skills", placeholder: "C, Python, problem solving…", wide: true },
  { key: "interests", label: "Interests", placeholder: "Coding, fitness, reading…", wide: true },
  { key: "strengths", label: "Strengths", placeholder: "Consistency, curiosity, focus…", wide: true },
  { key: "ambitions", label: "Future ambitions", placeholder: "What you dream of becoming…", wide: true },
  { key: "achievements", label: "Personal achievements", placeholder: "Awards, milestones, projects…", wide: true },
  { key: "currentGoals", label: "Current goals", placeholder: "What you're working towards right now…", wide: true },
  { key: "myVision", label: "My vision", placeholder: "Your overarching vision for life…", wide: true },
];

const VISION_FIELDS: Array<{ key: string; label: string; placeholder: string }> = [
  { key: "whoIam", label: "Who I am", placeholder: "Describe yourself honestly…" },
  { key: "become", label: "Who I want to become", placeholder: "The person you're growing into…" },
  { key: "achieve", label: "What I want to achieve", placeholder: "The outcomes you're chasing…" },
  { key: "longTerm", label: "My long-term goals", placeholder: "5–10 year goals…" },
  { key: "plans", label: "My future plans", placeholder: "The roadmap you're following…" },
];

type Vision = Record<string, string>;

export default function AboutPage() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [form, setForm] = useState<Record<string, string>>({});
  const [vision, setVision] = useState<Vision>({});
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const d = await api<{ item: Profile }>("/api/profile");
      setProfile(d.item);
      const f: Record<string, string> = {};
      for (const { key } of FIELDS) f[key] = String((d.item as any)[key] ?? "");
      setForm(f);
      setVision({
        whoIam: d.item.vision?.whoIam || "",
        become: d.item.vision?.become || "",
        achieve: d.item.vision?.achieve || "",
        longTerm: d.item.vision?.longTerm || "",
        plans: d.item.vision?.plans || "",
      });
    } catch (e: any) {
      toast(e.message || "Failed to load profile", "error");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const save = async () => {
    setBusy(true);
    try {
      const body: Record<string, unknown> = { ...form, vision };
      if (form.dob === "") body.dob = null;
      await api("/api/profile", { method: "PATCH", body });
      toast("Profile saved ✓");
    } catch (e: any) {
      toast(e.message || "Could not save", "error");
    } finally {
      setBusy(false);
    }
  };

  const onPhoto = (file: File | undefined) => {
    if (!file) return;
    if (file.size > 1_400_000) return toast("Image too large — max ~1 MB", "error");
    const reader = new FileReader();
    reader.onload = () => {
      setForm((f) => ({ ...f, photo: String(reader.result) }));
      setProfile((p) => (p ? { ...p, photo: String(reader.result) } : p));
    };
    reader.readAsDataURL(file);
  };

  const removePhoto = () => {
    setForm((f) => ({ ...f, photo: "" }));
    setProfile((p) => (p ? { ...p, photo: null } : p));
  };

  if (!profile) return <PageLoader label="Loading your profile…" />;

  const photo = form.photo || profile.photo || null;
  const name = form.fullName || "Your Name";

  return (
    <div className="space-y-5">
      {/* hero */}
      <div className="card overflow-hidden p-0">
        <div className="h-24 bg-gradient-to-r from-[var(--lavender)] via-[var(--pink)] to-[var(--blue)]" />
        <div className="-mt-12 flex flex-col items-center gap-4 px-6 pb-6 text-center sm:flex-row sm:items-end sm:text-left">
          <div className="relative">
            {photo ? (
              <img src={photo} alt="Profile" className="h-28 w-28 rounded-full border-4 border-[var(--card)] object-cover shadow-lg" />
            ) : (
              <div className="flex h-28 w-28 items-center justify-center rounded-full border-4 border-[var(--card)] bg-[var(--card)] shadow-lg">
                <Logo size={84} />
              </div>
            )}
            <label className="absolute bottom-1 right-1 cursor-pointer rounded-full border border-[var(--line)] bg-[var(--card)] p-2 text-[var(--muted)] shadow transition hover:text-[var(--ink)]" title="Change photo">
              📷
              <input type="file" accept="image/*" className="hidden" onChange={(e) => onPhoto(e.target.files?.[0])} />
            </label>
          </div>
          <div className="flex-1">
            <h1 className="text-2xl font-semibold tracking-tight">{name}</h1>
            <p className="text-[13px] text-[var(--muted)]">
              {[form.education, form.branch, form.college].filter(Boolean).join(" · ") || "Add your details below"}
            </p>
          </div>
          <div className="flex gap-2">
            {photo && (
              <button className="btn btn-ghost" onClick={removePhoto}>Remove photo</button>
            )}
            <button className="btn btn-primary" onClick={() => void save()} disabled={busy}>
              {busy ? "Saving…" : "Save profile"}
            </button>
          </div>
        </div>
      </div>

      {/* heading per spec */}
      <div className="flex items-center gap-3">
        <h2 className="text-lg font-semibold tracking-tight">ABOUT ME</h2>
        <div className="h-px flex-1 bg-[var(--line)]" />
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {FIELDS.filter((f) => !f.wide).map((f) => (
          <Field key={f.key} label={f.label}>
            {f.key === "dob" ? (
              <Input type="date" value={form[f.key] || ""} onChange={(e) => setForm({ ...form, [f.key]: e.target.value })} />
            ) : (
              <Input value={form[f.key] || ""} onChange={(e) => setForm({ ...form, [f.key]: e.target.value })} placeholder={f.placeholder} />
            )}
          </Field>
        ))}
      </div>

      <Field label="Introduction">
        <Textarea
          value={form.introduction || ""}
          onChange={(e) => setForm({ ...form, introduction: e.target.value })}
          placeholder="Write a short introduction about yourself — who you are, what drives you…"
          className="min-h-[110px]"
        />
      </Field>

      <div className="grid gap-4 md:grid-cols-2">
        {FIELDS.filter((f) => f.wide).map((f) => (
          <Field key={f.key} label={f.label} className={f.key === "myVision" ? "md:col-span-2" : ""}>
            <Textarea
              value={form[f.key] || ""}
              onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
              placeholder={f.placeholder}
              className={f.key === "myVision" ? "min-h-[90px]" : "min-h-[80px]"}
            />
          </Field>
        ))}
      </div>

      {/* vision */}
      <div className="card overflow-hidden p-0">
        <div className="border-b border-[var(--line)] bg-[var(--lavender)] px-5 py-4">
          <p className="text-[10.5px] font-bold uppercase tracking-[0.2em] text-[var(--lavender-deep)]">Life planning</p>
          <h2 className="text-lg font-semibold tracking-tight">MY LIFE VISION</h2>
        </div>
        <div className="grid gap-4 p-5 md:grid-cols-2">
          {VISION_FIELDS.map((f, i) => (
            <Field key={f.key} label={f.label} className={i >= 3 ? "md:col-span-2" : ""}>
              <Textarea
                value={vision[f.key] || ""}
                onChange={(e) => setVision({ ...vision, [f.key]: e.target.value })}
                placeholder={f.placeholder}
                className="min-h-[86px]"
              />
            </Field>
          ))}
        </div>
      </div>

      <div className="flex justify-end gap-2 pb-4">
        <button className="btn btn-ghost" onClick={() => void load()}>Reset changes</button>
        <button className="btn btn-primary px-6" onClick={() => void save()} disabled={busy}>
          {busy ? "Saving…" : "Save everything"}
        </button>
      </div>

      <p className="pb-2 text-center text-[11px] text-[var(--muted)]">
        Last updated {formatDate((profile.updatedAt as unknown as string) || todayStr(), { short: true })} · everything is stored on your private account
      </p>
    </div>
  );
}
