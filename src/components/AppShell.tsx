"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Logo, toast, ToastHost } from "./ui";
import { api, cn, formatDate, todayStr } from "@/lib/client";

/* ─────────────────────── icons ─────────────────────── */

const I = (path: React.ReactNode) => (p: { size?: number }) => (
  <svg
    width={p.size ?? 18}
    height={p.size ?? 18}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    {path}
  </svg>
);

const Icons = {
  dashboard: I(
    <>
      <rect x="3" y="3" width="7" height="9" rx="1.5" />
      <rect x="14" y="3" width="7" height="5" rx="1.5" />
      <rect x="14" y="12" width="7" height="9" rx="1.5" />
      <rect x="3" y="16" width="7" height="5" rx="1.5" />
    </>
  ),
  habits: I(
    <>
      <path d="M9 11l3 3L22 4" />
      <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
    </>
  ),
  tasks: I(
    <>
      <rect x="3" y="4" width="5" height="16" rx="1.5" />
      <rect x="10" y="4" width="5" height="11" rx="1.5" />
      <rect x="17" y="4" width="4" height="7" rx="1.5" />
    </>
  ),
  calendar: I(
    <>
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M8 3v4M16 3v4M3 11h18" />
    </>
  ),
  workout: I(
    <>
      <path d="M6.5 6.5v11M17.5 6.5v11M3.5 9.5v5M20.5 9.5v5M6.5 12h11" />
    </>
  ),
  diary: I(
    <>
      <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
      <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
    </>
  ),
  money: I(
    <>
      <rect x="2" y="6" width="20" height="13" rx="2.5" />
      <path d="M2 10h20" />
      <circle cx="17.5" cy="15" r="1.2" fill="currentColor" stroke="none" />
    </>
  ),
  rules: I(
    <>
      <path d="M12 3l8 4v5c0 4.5-3.2 8.4-8 9.5C7.2 20.4 4 16.5 4 12V7l8-4z" />
      <path d="M9 12l2 2 4-4" />
    </>
  ),
  about: I(
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21c0-3.5 3.6-6 8-6s8 2.5 8 6" />
    </>
  ),
  settings: I(
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.7 1.7 0 0 0-1.87-.34 1.7 1.7 0 0 0-1.03 1.56V21a2 2 0 1 1-4 0v-.09a1.7 1.7 0 0 0-1.11-1.56 1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.7 1.7 0 0 0 4.6 15a1.7 1.7 0 0 0-1.56-1.03H3a2 2 0 1 1 0-4h.09A1.7 1.7 0 0 0 4.6 8.86a1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.7 1.7 0 0 0 1.87.34H9a1.7 1.7 0 0 0 1-1.56V3a2 2 0 1 1 4 0v.09c0 .68.4 1.3 1.03 1.56a1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.7 1.7 0 0 0-.34 1.87V9c.26.63.88 1.03 1.56 1.03H21a2 2 0 1 1 0 4h-.09a1.7 1.7 0 0 0-1.51 1z" />
    </>
  ),
  search: I(
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </>
  ),
  bell: I(
    <>
      <path d="M18 8a6 6 0 1 0-12 0c0 7-3 8-3 8h18s-3-1-3-8" />
      <path d="M13.7 21a2 2 0 0 1-3.4 0" />
    </>
  ),
  plus: I(<path d="M12 5v14M5 12h14" />),
  lock: I(
    <>
      <rect x="4" y="11" width="16" height="10" rx="2" />
      <path d="M8 11V7a4 4 0 0 1 8 0v4" />
    </>
  ),
  menu: I(<path d="M4 7h16M4 12h16M4 17h16" />),
  chevron: I(<path d="m9 18 6-6-6-6" />),
  logout: I(
    <>
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <path d="m16 17 5-5-5-5M21 12H9" />
    </>
  ),
};

/* ─────────────────────── nav ─────────────────────── */

const NAV = [
  { section: "Overview", items: [
    { href: "/dashboard", label: "Dashboard", icon: Icons.dashboard },
    { href: "/habits", label: "Daily Habits", icon: Icons.habits },
    { href: "/tasks", label: "Work & Tasks", icon: Icons.tasks },
    { href: "/calendar", label: "Calendar", icon: Icons.calendar },
  ]},
  { section: "Wellness", items: [
    { href: "/workout", label: "Workout & Yoga", icon: Icons.workout },
    { href: "/diary", label: "My Diary", icon: Icons.diary },
  ]},
  { section: "Life", items: [
    { href: "/money", label: "Money Management", icon: Icons.money },
    { href: "/rules", label: "My Rules", icon: Icons.rules },
    { href: "/about", label: "My Introduction", icon: Icons.about },
  ]},
];

type SearchItem = { type: string; title: string; subtitle: string; href: string };
type Notif = { type: string; title: string };

/* ─────────────────────── shell ─────────────────────── */

export default function AppShell({
  children,
  theme,
  autoLockMinutes,
  displayName,
  pinEnabled,
}: {
  children: React.ReactNode;
  theme: string;
  autoLockMinutes: number;
  displayName: string;
  pinEnabled: boolean;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [q, setQ] = useState("");
  const [results, setResults] = useState<SearchItem[]>([]);
  const [searchOpen, setSearchOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [quickOpen, setQuickOpen] = useState(false);
  const [notifs, setNotifs] = useState<Notif[]>([]);
  const [notifLoaded, setNotifLoaded] = useState(false);
  const idleRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  /* sidebar state persists */
  useEffect(() => {
    setCollapsed(localStorage.getItem("plos-sidebar") === "1");
    // Initialization succeeded — clear the InitError auto-retry counter.
    try {
      sessionStorage.removeItem("plosInitRetries");
    } catch {
      /* ignore */
    }
  }, []);

  const toggleCollapsed = () => {
    setCollapsed((c) => {
      localStorage.setItem("plos-sidebar", c ? "0" : "1");
      return !c;
    });
  };

  /* theme sync */
  useEffect(() => {
    const apply = (t: string) => {
      const dark = t === "dark" || (t === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
      document.documentElement.classList.toggle("dark", dark);
    };
    apply(theme);
    localStorage.setItem("plos-theme", theme);
  }, [theme]);

  /* auto-lock idle timer */
  const lockNow = useCallback(async () => {
    try {
      await api("/api/auth/lock", { method: "POST" });
    } catch {
      /* ignore */
    }
    window.location.href = "/habits";
  }, []);

  useEffect(() => {
    if (!pinEnabled) return;
    const reset = () => {
      if (idleRef.current) clearTimeout(idleRef.current);
      idleRef.current = setTimeout(() => {
        toast("Locked after inactivity", "info");
        void lockNow();
      }, Math.max(1, autoLockMinutes) * 60_000);
    };
    const events = ["mousedown", "keydown", "scroll", "touchstart", "pointermove"];
    events.forEach((e) => window.addEventListener(e, reset, { passive: true }));
    reset();
    return () => {
      events.forEach((e) => window.removeEventListener(e, reset));
      if (idleRef.current) clearTimeout(idleRef.current);
    };
  }, [autoLockMinutes, pinEnabled, lockNow]);

  /* close dropdowns on route change */
  useEffect(() => {
    setMobileOpen(false);
    setSearchOpen(false);
    setNotifOpen(false);
    setQuickOpen(false);
  }, [pathname]);

  /* search */
  useEffect(() => {
    if (q.trim().length < 2) {
      setResults([]);
      return;
    }
    const t = setTimeout(async () => {
      try {
        const data = await api<{ items: SearchItem[] }>(`/api/search?q=${encodeURIComponent(q)}`);
        setResults(data.items);
      } catch {
        /* ignore */
      }
    }, 250);
    return () => clearTimeout(t);
  }, [q]);

  /* notifications (lazy) */
  const openNotifs = async () => {
    setNotifOpen((o) => !o);
    if (!notifLoaded) {
      setNotifLoaded(true);
      try {
        const data = await api<{ notifications: Notif[] }>(`/api/dashboard?today=${todayStr()}`);
        setNotifs(data.notifications || []);
      } catch {
        /* ignore */
      }
    }
  };

  const handleLock = async () => {
    if (pinEnabled) {
      await lockNow();
    } else {
      toast("Set up a PIN first (Settings → PIN lock)", "info");
      router.push("/settings");
    }
  };

  const quickItems = [
    { label: "New habit", href: "/habits?new=1" },
    { label: "New task", href: "/tasks?new=1" },
    { label: "New event", href: "/calendar?new=1" },
    { label: "Log workout", href: "/workout?new=1" },
    { label: "Diary entry", href: "/diary?new=1" },
    { label: "Add expense", href: "/money?new=expense" },
    { label: "Add income", href: "/money?new=income" },
  ];

  const today = todayStr();

  const sidebar = (
    <aside
      className={cn(
        "fixed inset-y-0 left-0 z-40 flex flex-col border-r border-[var(--line)] bg-[var(--card)] transition-all duration-200",
        "lg:translate-x-0",
        collapsed ? "w-[74px]" : "w-[248px]",
        mobileOpen ? "translate-x-0" : "-translate-x-full"
      )}
    >
      {/* brand */}
      <div className={cn("flex items-center gap-2.5 px-4 py-4", collapsed && "justify-center px-0")}>
        <Logo size={36} />
        {!collapsed && (
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold tracking-tight">P Life OS</p>
            <p className="truncate text-[10px] font-medium uppercase tracking-wider text-[var(--muted)]">Personal OS</p>
          </div>
        )}
        {!collapsed && (
          <button
            onClick={toggleCollapsed}
            className="hidden rounded-lg p-1.5 text-[var(--muted)] transition hover:bg-[var(--card-2)] hover:text-[var(--ink)] lg:block"
            aria-label="Collapse sidebar"
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d="m15 18-6-6 6-6" />
            </svg>
          </button>
        )}
      </div>

      {/* nav */}
      <nav className="flex-1 overflow-y-auto px-2.5 pb-4">
        {NAV.map((group) => (
          <div key={group.section} className="mb-4">
            {!collapsed && (
              <p className="mb-1.5 px-2.5 text-[10px] font-bold uppercase tracking-[0.09em] text-[var(--muted)]">
                {group.section}
              </p>
            )}
            <ul className="space-y-1">
              {group.items.map((item) => {
                const active = pathname === item.href || pathname.startsWith(item.href + "/");
                const Icon = item.icon;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      title={collapsed ? item.label : undefined}
                      className={cn(
                        "flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-[13px] font-medium transition-colors",
                        collapsed && "justify-center px-0 py-2.5",
                        active
                          ? "bg-[var(--lavender)] text-[var(--lavender-deep)]"
                          : "text-[var(--muted)] hover:bg-[var(--card-2)] hover:text-[var(--ink)]"
                      )}
                    >
                      <Icon size={17} />
                      {!collapsed && <span className="truncate">{item.label}</span>}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      {/* footer */}
      <div className="border-t border-[var(--line)] px-2.5 py-3">
        <Link
          href="/settings"
          className={cn(
            "flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-[13px] font-medium transition-colors",
            collapsed && "justify-center px-0",
            pathname.startsWith("/settings")
              ? "bg-[var(--lavender)] text-[var(--lavender-deep)]"
              : "text-[var(--muted)] hover:bg-[var(--card-2)] hover:text-[var(--ink)]"
          )}
        >
          <Icons.settings size={17} />
          {!collapsed && <span>Settings</span>}
        </Link>
        {collapsed && (
          <button
            onClick={toggleCollapsed}
            className="mt-1 hidden w-full items-center justify-center rounded-xl px-2 py-2 text-[var(--muted)] transition hover:bg-[var(--card-2)] hover:text-[var(--ink)] lg:flex"
            aria-label="Expand sidebar"
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d="m9 18 6-6-6-6" />
            </svg>
          </button>
        )}
      </div>
    </aside>
  );

  return (
    <div className="min-h-screen bg-[var(--app)]">
      {sidebar}
      {mobileOpen && (
        <div className="fixed inset-0 z-30 bg-black/30 lg:hidden" onClick={() => setMobileOpen(false)} />
      )}

      <div className={cn("transition-all duration-200", collapsed ? "lg:ml-[74px]" : "lg:ml-[248px]")}>
        {/* topbar */}
        <header className="sticky top-0 z-20 border-b border-[var(--line)] bg-[color-mix(in_srgb,var(--app)_86%,transparent)] backdrop-blur-md">
          <div className="flex h-14 items-center gap-2 px-3 sm:gap-3 sm:px-5">
            <button
              onClick={() => setMobileOpen(true)}
              className="rounded-lg p-2 text-[var(--muted)] transition hover:bg-[var(--card-2)] lg:hidden"
              aria-label="Open menu"
            >
              <Icons.menu size={18} />
            </button>

            <div className="hidden min-w-0 md:block">
              <p className="truncate text-[13px] font-semibold leading-tight tracking-tight">
                {formatDate(today, { weekday: true })}
              </p>
            </div>

            {/* search */}
            <div className="relative ml-auto w-full max-w-[240px] sm:ml-4 sm:max-w-[280px]">
              <input
                value={q}
                onChange={(e) => {
                  setQ(e.target.value);
                  setSearchOpen(true);
                }}
                onFocus={() => setSearchOpen(true)}
                placeholder="Search…"
                className="input py-1.5 pl-8 text-[13px]"
                aria-label="Search"
              />
              <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--muted)]">
                <Icons.search size={15} />
              </span>
              {searchOpen && q.trim().length >= 2 && (
                <div className="card absolute right-0 top-[calc(100%+6px)] max-h-80 w-full min-w-[260px] overflow-y-auto p-1.5 shadow-lg">
                  {results.length === 0 ? (
                    <p className="px-3 py-4 text-center text-xs text-[var(--muted)]">No matches found</p>
                  ) : (
                    results.map((r, i) => (
                      <Link
                        key={i}
                        href={r.href}
                        className="flex items-center justify-between gap-3 rounded-lg px-3 py-2 transition hover:bg-[var(--card-2)]"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-[13px] font-medium">{r.title}</p>
                          <p className="truncate text-[11px] text-[var(--muted)]">{r.subtitle}</p>
                        </div>
                        <span className="chip shrink-0 bg-[var(--lavender)] text-[var(--lavender-deep)]">{r.type}</span>
                      </Link>
                    ))
                  )}
                </div>
              )}
            </div>

            {/* notifications */}
            <div className="relative">
              <button
                onClick={() => void openNotifs()}
                className="relative rounded-lg p-2 text-[var(--muted)] transition hover:bg-[var(--card-2)] hover:text-[var(--ink)]"
                aria-label="Notifications"
              >
                <Icons.bell size={17} />
                {notifs.length > 0 && (
                  <span className="absolute right-1 top-1 h-2 w-2 rounded-full bg-[var(--pink-deep)]" />
                )}
              </button>
              {notifOpen && (
                <div className="card absolute right-0 top-[calc(100%+6px)] w-72 p-2 shadow-lg">
                  <p className="px-2 py-1.5 text-[11px] font-bold uppercase tracking-wider text-[var(--muted)]">
                    Notifications
                  </p>
                  {notifs.length === 0 ? (
                    <p className="px-2 py-4 text-center text-xs text-[var(--muted)]">You're all caught up 🎉</p>
                  ) : (
                    notifs.slice(0, 8).map((n, i) => (
                      <div key={i} className="flex items-start gap-2 rounded-lg px-2 py-2 hover:bg-[var(--card-2)]">
                        <span
                          className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full"
                          style={{
                            background:
                              n.type === "overdue" ? "var(--danger)" : n.type === "event" ? "var(--blue-deep)" : "var(--lavender-deep)",
                          }}
                        />
                        <p className="text-[12.5px] leading-snug">{n.title}</p>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>

            {/* quick add */}
            <div className="relative">
              <button onClick={() => setQuickOpen((o) => !o)} className="btn btn-primary py-1.5">
                <Icons.plus size={14} />
                <span className="hidden sm:inline">Quick Add</span>
              </button>
              {quickOpen && (
                <div className="card absolute right-0 top-[calc(100%+6px)] w-44 p-1.5 shadow-lg">
                  {quickItems.map((item) => (
                    <Link
                      key={item.label}
                      href={item.href}
                      className="block rounded-lg px-3 py-2 text-[13px] font-medium text-[var(--ink)] transition hover:bg-[var(--card-2)]"
                    >
                      {item.label}
                    </Link>
                  ))}
                </div>
              )}
            </div>

            {/* profile */}
            <Link
              href="/about"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--lavender)] text-[13px] font-bold text-[var(--lavender-deep)] transition hover:brightness-95"
              title={displayName}
            >
              {(displayName || "P").charAt(0).toUpperCase()}
            </Link>

            {/* lock */}
            <button
              onClick={() => void handleLock()}
              className="rounded-lg p-2 text-[var(--muted)] transition hover:bg-[var(--card-2)] hover:text-[var(--ink)]"
              title="Lock website"
              aria-label="Lock website"
            >
              <Icons.lock size={16} />
            </button>
          </div>
        </header>

        {/* page */}
        <main className="mx-auto w-full max-w-[1400px] px-3 py-5 sm:px-5 sm:py-6">{children}</main>
      </div>

      <ToastHost />
    </div>
  );
}
