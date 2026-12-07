"use client";

import { useEffect, useMemo, useState } from "react";
import {
  earnedPoints,
  formatCountdown,
  formatDateTime,
  formatDeadlineLabel,
  isClaimReady,
  isOverdue,
  nextClaimAt,
  todayKey,
  uid,
  yesterdayKey,
  TYPE_COLORS,
  TYPE_LABELS,
  type Garapan,
  type GarapanType,
  type StreakState,
} from "../lib/types";
import { seedGarapans } from "../lib/seed";

const ITEMS_KEY = "garapan-tracker:items:v1";
const STREAK_KEY = "garapan-tracker:streak:v1";

const KNOWN_CHAINS = [
  "Asentum Testnet",
  "FLOP Testnet",
  "Arbitrum Sepolia",
  "Base",
  "BNB Chain",
  "Ethereum",
  "Solana",
  "LONGYU",
  "Robinhood Chain",
];

type StatusFilter = "all" | "ready" | "active" | "overdue" | "done";

function loadItems(): Garapan[] {
  try {
    const raw = localStorage.getItem(ITEMS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Garapan[];
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    /* fall through to seed */
  }
  const seed = seedGarapans();
  try {
    localStorage.setItem(ITEMS_KEY, JSON.stringify(seed));
  } catch {
    /* storage unavailable */
  }
  return seed;
}

function loadStreak(): StreakState {
  try {
    const raw = localStorage.getItem(STREAK_KEY);
    if (raw) return JSON.parse(raw) as StreakState;
  } catch {
    /* ignore */
  }
  return { lastClaimDate: null, streak: 0 };
}

function saveItems(items: Garapan[]) {
  try {
    localStorage.setItem(ITEMS_KEY, JSON.stringify(items));
  } catch {
    /* ignore */
  }
}

function saveStreak(s: StreakState) {
  try {
    localStorage.setItem(STREAK_KEY, JSON.stringify(s));
  } catch {
    /* ignore */
  }
}

interface FormState {
  name: string;
  chain: string;
  type: GarapanType;
  points: string;
  cycleHours: string;
  deadline: string;
  notes: string;
}

const EMPTY_FORM: FormState = {
  name: "",
  chain: "",
  type: "faucet",
  points: "10",
  cycleHours: "6",
  deadline: "",
  notes: "",
};

function formFromGarapan(g: Garapan): FormState {
  return {
    name: g.name,
    chain: g.chain,
    type: g.type,
    points: String(g.points),
    cycleHours: String(g.cycleHours),
    deadline: g.deadline,
    notes: g.notes,
  };
}

export default function Tracker() {
  const [items, setItems] = useState<Garapan[]>([]);
  const [streak, setStreak] = useState<StreakState>({ lastClaimDate: null, streak: 0 });
  const [hydrated, setHydrated] = useState(false);
  const [now, setNow] = useState(() => new Date());
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [chainFilter, setChainFilter] = useState("all");
  const [modal, setModal] = useState<null | { mode: "add" } | { mode: "edit"; id: string }>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [formError, setFormError] = useState("");
  const [toast, setToast] = useState("");

  useEffect(() => {
    setItems(loadItems());
    setStreak(loadStreak());
    setHydrated(true);
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  // ---- derived stats ----
  const totalEarned = useMemo(() => items.reduce((s, g) => s + earnedPoints(g), 0), [items]);
  const activeCount = useMemo(() => items.filter((g) => g.status === "active").length, [items]);
  const doneCount = useMemo(() => items.filter((g) => g.status === "done").length, [items]);
  const readyCount = useMemo(
    () => items.filter((g) => g.status === "active" && isClaimReady(g, now)).length,
    [items, now],
  );
  const overdueCount = useMemo(
    () => items.filter((g) => isOverdue(g, now)).length,
    [items, now],
  );
  const completionPct = items.length === 0 ? 0 : Math.round((doneCount / items.length) * 100);

  const nextClaim = useMemo(() => {
    let best: { g: Garapan; at: Date } | null = null;
    for (const g of items) {
      if (g.status !== "active") continue;
      const at = nextClaimAt(g);
      if (!at) continue;
      if (!best || at.getTime() < best.at.getTime()) best = { g, at };
    }
    return best;
  }, [items]);

  const chains = useMemo(() => {
    const set = new Set(items.map((g) => g.chain));
    return Array.from(set).sort();
  }, [items]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items
      .filter((g) => {
        if (q && !`${g.name} ${g.chain} ${g.notes}`.toLowerCase().includes(q)) return false;
        if (chainFilter !== "all" && g.chain !== chainFilter) return false;
        switch (statusFilter) {
          case "ready":
            return g.status === "active" && isClaimReady(g, now);
          case "active":
            return g.status === "active";
          case "overdue":
            return isOverdue(g, now);
          case "done":
            return g.status === "done";
          default:
            return true;
        }
      })
      .sort((a, b) => {
        // ready-to-claim first, then soonest deadline, then name
        const aReady = a.status === "active" && isClaimReady(a, now) ? 0 : 1;
        const bReady = b.status === "active" && isClaimReady(b, now) ? 0 : 1;
        if (aReady !== bReady) return aReady - bReady;
        const aD = a.deadline || "9999-12-31";
        const bD = b.deadline || "9999-12-31";
        if (aD !== bD) return aD < bD ? -1 : 1;
        return a.name.localeCompare(b.name);
      });
  }, [items, search, statusFilter, chainFilter, now]);

  // ---- actions ----
  function applyStreakOnClaim(current: StreakState, at: Date): StreakState {
    const today = todayKey(at);
    if (current.lastClaimDate === today) return current;
    if (current.lastClaimDate === yesterdayKey(at)) {
      return { lastClaimDate: today, streak: current.streak + 1 };
    }
    return { lastClaimDate: today, streak: 1 };
  }

  function claim(id: string) {
    const target = items.find((g) => g.id === id);
    if (!target || target.status !== "active") return;
    const at = new Date();
    const next = items.map((g) => {
      if (g.id !== id) return g;
      if (g.cycleHours > 0) {
        return { ...g, lastClaimAt: at.toISOString(), claims: g.claims + 1 };
      }
      return { ...g, status: "done" as const, claims: g.claims + 1, lastClaimAt: at.toISOString() };
    });
    setItems(next);
    saveItems(next);
    const ns = applyStreakOnClaim(streak, at);
    setStreak(ns);
    saveStreak(ns);
    setToast(`+${target.points} pts — ${target.name} claimed. Streak: ${ns.streak} day${ns.streak === 1 ? "" : "s"}.`);
  }

  function openAdd() {
    setForm(EMPTY_FORM);
    setFormError("");
    setModal({ mode: "add" });
  }

  function openEdit(g: Garapan) {
    setForm(formFromGarapan(g));
    setFormError("");
    setModal({ mode: "edit", id: g.id });
  }

  function saveForm() {
    const name = form.name.trim();
    if (!name) {
      setFormError("Give your garapan a name.");
      return;
    }
    const points = Math.max(0, Math.floor(Number(form.points) || 0));
    const cycle = Math.max(0, Math.floor(Number(form.cycleHours) || 0));
    if (modal?.mode === "edit") {
      const next = items.map((g) =>
        g.id === modal.id
          ? {
              ...g,
              name,
              chain: form.chain.trim() || "Unknown chain",
              type: form.type,
              points,
              cycleHours: cycle,
              deadline: form.deadline,
              notes: form.notes.trim(),
            }
          : g,
      );
      setItems(next);
      saveItems(next);
      setToast(`${name} updated.`);
    } else {
      const g: Garapan = {
        id: uid(),
        name,
        chain: form.chain.trim() || "Unknown chain",
        type: form.type,
        points,
        cycleHours: cycle,
        deadline: form.deadline,
        notes: form.notes.trim(),
        lastClaimAt: null,
        claims: 0,
        status: "active",
        createdAt: new Date().toISOString(),
      };
      const next = [g, ...items];
      setItems(next);
      saveItems(next);
      setToast(`${name} added to your tracker.`);
    }
    setModal(null);
  }

  function remove(id: string) {
    const target = items.find((g) => g.id === id);
    if (!target) return;
    if (!window.confirm(`Delete "${target.name}" from your tracker?`)) return;
    const next = items.filter((g) => g.id !== id);
    setItems(next);
    saveItems(next);
    setToast(`${target.name} deleted.`);
  }

  function resetDemo() {
    if (!window.confirm("Reset the tracker to the example garapans? Your current list will be replaced.")) return;
    const seed = seedGarapans();
    setItems(seed);
    saveItems(seed);
    const ns: StreakState = { lastClaimDate: null, streak: 0 };
    setStreak(ns);
    saveStreak(ns);
    setToast("Tracker reset to example data.");
  }

  // ---- render helpers ----
  const ringR = 26;
  const ringC = 2 * Math.PI * ringR;

  const statusChips: { key: StatusFilter; label: string; count: number }[] = [
    { key: "all", label: "All", count: items.length },
    { key: "ready", label: "Ready to claim", count: readyCount },
    { key: "active", label: "Active", count: activeCount },
    { key: "overdue", label: "Overdue", count: overdueCount },
    { key: "done", label: "Done", count: doneCount },
  ];

  if (!hydrated) {
    return (
      <div className="min-h-screen bg-zinc-950 text-zinc-100 flex items-center justify-center">
        <p className="text-zinc-400">Loading your garapans…</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-zinc-800/80 bg-zinc-950/85 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-400 text-zinc-950 text-lg font-black">
              ✦
            </span>
            <div>
              <h1 className="text-lg font-bold leading-tight tracking-tight">Garapan Tracker</h1>
              <p className="text-[11px] leading-tight text-zinc-400">Never miss a claim</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="hidden items-center gap-1.5 rounded-full bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-amber-300 ring-1 ring-zinc-800 sm:flex">
              🔥 {streak.streak}-day streak
            </span>
            <button
              onClick={openAdd}
              className="rounded-full bg-emerald-400 px-4 py-2 text-sm font-bold text-zinc-950 transition hover:bg-emerald-300 active:scale-95"
            >
              + Add garapan
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 pb-16">
        {/* Hero */}
        <section className="pt-6">
          <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
            Every airdrop, faucet &amp; quest.
            <span className="block bg-gradient-to-r from-emerald-300 via-lime-300 to-amber-300 bg-clip-text text-transparent">
              One countdown away.
            </span>
          </h2>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-zinc-400">
            Track claim cycles, deadlines and points across all your testnet grinds — no wallet
            connection, no spreadsheets. Your data stays in your browser.
          </p>
        </section>

        {/* Next claim hero */}
        <section className="mt-6">
          {nextClaim ? (
            <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-emerald-500/25 via-zinc-900 to-zinc-900 p-5 ring-1 ring-emerald-500/30">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-widest text-emerald-300">
                    {isClaimReady(nextClaim.g, now) ? "Ready to claim now" : "Next claim in"}
                  </p>
                  <p className="mt-1 text-xl font-bold">{nextClaim.g.name}</p>
                  <p className="text-sm text-zinc-400">
                    {nextClaim.g.chain} · {TYPE_LABELS[nextClaim.g.type]} · {nextClaim.g.points} pts
                    per claim · every {nextClaim.g.cycleHours}h
                  </p>
                </div>
                <div className="text-right">
                  <p className="font-mono text-3xl font-bold tabular-nums text-emerald-300 sm:text-4xl">
                    {formatCountdown(nextClaim.at, now)}
                  </p>
                  <p className="mt-1 text-xs text-zinc-400">
                    {isClaimReady(nextClaim.g, now)
                      ? "Claim window is open"
                      : `Next window opens ${formatDateTime(nextClaim.at.toISOString())}`}
                  </p>
                </div>
              </div>
              <button
                onClick={() => claim(nextClaim.g.id)}
                disabled={!isClaimReady(nextClaim.g, now)}
                className="mt-4 rounded-full bg-emerald-400 px-5 py-2.5 text-sm font-bold text-zinc-950 transition hover:bg-emerald-300 active:scale-95 disabled:cursor-not-allowed disabled:bg-zinc-700 disabled:text-zinc-400"
              >
                {isClaimReady(nextClaim.g, now)
                  ? `Claim ${nextClaim.g.name} (+${nextClaim.g.points} pts)`
                  : "Claim opens soon — wait for the timer"}
              </button>
            </div>
          ) : (
            <div className="rounded-2xl bg-zinc-900 p-5 ring-1 ring-zinc-800">
              <p className="text-sm font-semibold">No repeating claims scheduled</p>
              <p className="mt-1 text-sm text-zinc-400">
                Add a garapan with a claim cycle (e.g. every 6h) and your next countdown will show
                up here.
              </p>
            </div>
          )}
        </section>

        {/* Stats */}
        <section className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-2xl bg-zinc-900 p-4 ring-1 ring-zinc-800">
            <p className="text-xs font-medium uppercase tracking-wide text-zinc-400">Points earned</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-emerald-300">
              {totalEarned.toLocaleString()}
            </p>
            <p className="text-xs text-zinc-500">across {items.length} garapans</p>
          </div>
          <div className="rounded-2xl bg-zinc-900 p-4 ring-1 ring-zinc-800">
            <p className="text-xs font-medium uppercase tracking-wide text-zinc-400">Active tasks</p>
            <p className="mt-1 text-2xl font-bold tabular-nums">{activeCount}</p>
            <p className="text-xs text-zinc-500">
              {readyCount} ready to claim · {overdueCount} overdue
            </p>
          </div>
          <div className="rounded-2xl bg-zinc-900 p-4 ring-1 ring-zinc-800">
            <p className="text-xs font-medium uppercase tracking-wide text-zinc-400">Day streak</p>
            <p className="mt-1 text-2xl font-bold tabular-nums">
              🔥 {streak.streak}
              <span className="text-sm font-medium text-zinc-400"> day{streak.streak === 1 ? "" : "s"}</span>
            </p>
            <p className="text-xs text-zinc-500">
              {streak.lastClaimDate ? `last claim ${streak.lastClaimDate}` : "claim something to start"}
            </p>
          </div>
          <div className="flex items-center gap-3 rounded-2xl bg-zinc-900 p-4 ring-1 ring-zinc-800">
            <svg width="64" height="64" viewBox="0 0 64 64" className="-rotate-90">
              <circle cx="32" cy="32" r={ringR} fill="none" stroke="#27272a" strokeWidth="7" />
              <circle
                cx="32"
                cy="32"
                r={ringR}
                fill="none"
                stroke="#34d399"
                strokeWidth="7"
                strokeLinecap="round"
                strokeDasharray={ringC}
                strokeDashoffset={ringC * (1 - completionPct / 100)}
              />
              <text
                x="32"
                y="36"
                textAnchor="middle"
                className="fill-zinc-100 text-[13px] font-bold"
                transform="rotate(90 32 32)"
              >
                {completionPct}%
              </text>
            </svg>
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-zinc-400">Completed</p>
              <p className="text-sm font-semibold">
                {doneCount} of {items.length} done
              </p>
              <p className="text-xs text-zinc-500">keep grinding</p>
            </div>
          </div>
        </section>

        {/* Filters */}
        <section className="mt-6 flex flex-col gap-3">
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search garapans, chains, notes…"
              className="w-full flex-1 rounded-full border border-zinc-800 bg-zinc-900 px-4 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-emerald-400 focus:outline-none"
            />
            <select
              value={chainFilter}
              onChange={(e) => setChainFilter(e.target.value)}
              className="rounded-full border border-zinc-800 bg-zinc-900 px-4 py-2.5 text-sm text-zinc-100 focus:border-emerald-400 focus:outline-none"
            >
              <option value="all">All chains</option>
              {chains.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-wrap gap-2">
            {statusChips.map((chip) => (
              <button
                key={chip.key}
                onClick={() => setStatusFilter(chip.key)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold ring-1 transition active:scale-95 ${
                  statusFilter === chip.key
                    ? "bg-emerald-400 text-zinc-950 ring-emerald-400"
                    : "bg-zinc-900 text-zinc-300 ring-zinc-800 hover:ring-zinc-600"
                }`}
              >
                {chip.label} · {chip.count}
              </button>
            ))}
          </div>
        </section>

        {/* List */}
        <section className="mt-5">
          {filtered.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-zinc-700 bg-zinc-900/50 px-6 py-14 text-center">
              <p className="text-4xl">🛰️</p>
              <p className="mt-3 text-lg font-bold">
                {items.length === 0 ? "No garapans yet" : "Nothing matches those filters"}
              </p>
              <p className="mx-auto mt-1 max-w-sm text-sm text-zinc-400">
                {items.length === 0
                  ? "Add your first airdrop, faucet or quest and the countdowns start ticking."
                  : "Try a different search term or clear the filters to see your garapans."}
              </p>
              <button
                onClick={openAdd}
                className="mt-5 rounded-full bg-emerald-400 px-5 py-2.5 text-sm font-bold text-zinc-950 transition hover:bg-emerald-300 active:scale-95"
              >
                + Add your first garapan
              </button>
            </div>
          ) : (
            <ul className="grid gap-3 sm:grid-cols-2">
              {filtered.map((g) => {
                const next = nextClaimAt(g);
                const ready = isClaimReady(g, now);
                const overdue = isOverdue(g, now);
                return (
                  <li
                    key={g.id}
                    className="flex flex-col rounded-2xl bg-zinc-900 p-4 ring-1 ring-zinc-800"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="truncate text-base font-bold">{g.name}</h3>
                        <p className="truncate text-xs text-zinc-400">{g.chain}</p>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold ring-1 ${TYPE_COLORS[g.type]}`}
                      >
                        {TYPE_LABELS[g.type]}
                      </span>
                    </div>

                    <div className="mt-3 flex flex-wrap gap-2 text-xs">
                      <span className="rounded-full bg-zinc-800 px-2.5 py-1 font-semibold text-zinc-200">
                        {g.points} pts {g.cycleHours > 0 ? `/ ${g.cycleHours}h` : "one-off"}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-1 font-semibold ${
                          g.status === "done"
                            ? "bg-emerald-500/15 text-emerald-300"
                            : overdue
                              ? "bg-red-500/15 text-red-300"
                              : "bg-zinc-800 text-zinc-200"
                        }`}
                      >
                        {g.status === "done"
                          ? "✓ Done"
                          : overdue
                            ? "⚠ Overdue"
                            : `Deadline ${formatDeadlineLabel(g.deadline, now)}`}
                      </span>
                      {g.claims > 0 && (
                        <span className="rounded-full bg-zinc-800 px-2.5 py-1 font-semibold text-zinc-200">
                          {g.claims} claim{g.claims === 1 ? "" : "s"} · {earnedPoints(g)} pts earned
                        </span>
                      )}
                    </div>

                    {next && g.status === "active" && (
                      <p className="mt-3 font-mono text-sm tabular-nums">
                        <span className="text-zinc-400">Next claim: </span>
                        <span className={ready ? "font-bold text-emerald-300" : "text-zinc-100"}>
                          {formatCountdown(next, now)}
                        </span>
                        <span className="ml-2 text-xs text-zinc-500">
                          {ready ? "· ready now" : `· ${formatDateTime(next.toISOString())}`}
                        </span>
                      </p>
                    )}
                    {g.notes && <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-zinc-400">{g.notes}</p>}

                    <div className="mt-4 flex gap-2 border-t border-zinc-800 pt-3">
                      {g.status === "active" && (
                        <button
                          onClick={() => claim(g.id)}
                          disabled={g.cycleHours > 0 && !ready}
                          className="flex-1 rounded-full bg-emerald-400 px-3 py-2 text-xs font-bold text-zinc-950 transition hover:bg-emerald-300 active:scale-95 disabled:cursor-not-allowed disabled:bg-zinc-700 disabled:text-zinc-400"
                        >
                          {g.cycleHours > 0
                            ? ready
                              ? `Claim +${g.points} pts`
                              : "Not ready yet"
                            : `Complete +${g.points} pts`}
                        </button>
                      )}
                      <button
                        onClick={() => openEdit(g)}
                        className="rounded-full bg-zinc-800 px-3 py-2 text-xs font-bold text-zinc-200 ring-1 ring-zinc-700 transition hover:bg-zinc-700 active:scale-95"
                      >
                        Edit
                      </button>
                      <button
                        onClick={() => remove(g.id)}
                        className="rounded-full bg-zinc-800 px-3 py-2 text-xs font-bold text-red-300 ring-1 ring-zinc-700 transition hover:bg-zinc-700 active:scale-95"
                        aria-label={`Delete ${g.name}`}
                      >
                        ✕
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <footer className="mt-10 flex flex-wrap items-center justify-between gap-3 border-t border-zinc-800 pt-4 text-xs text-zinc-500">
          <p>
            Garapan Tracker — built with AWS Amplify. Data lives in your browser (localStorage).
          </p>
          <button onClick={resetDemo} className="underline hover:text-zinc-300">
            Reset to example data
          </button>
        </footer>
      </main>

      {/* Add / Edit modal */}
      {modal && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-0 backdrop-blur-sm sm:items-center sm:p-4"
          onClick={() => setModal(null)}
        >
          <div
            className="w-full max-w-md rounded-t-2xl bg-zinc-900 p-5 ring-1 ring-zinc-700 sm:rounded-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-lg font-bold">{modal.mode === "add" ? "Add a garapan" : "Edit garapan"}</h3>
            <div className="mt-4 flex flex-col gap-3">
              <label className="text-xs font-semibold text-zinc-300">
                Name *
                <input
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="e.g. Asentum"
                  className="mt-1 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2.5 text-sm font-normal text-zinc-100 placeholder:text-zinc-500 focus:border-emerald-400 focus:outline-none"
                />
              </label>
              <label className="text-xs font-semibold text-zinc-300">
                Chain / network
                <input
                  value={form.chain}
                  onChange={(e) => setForm({ ...form, chain: e.target.value })}
                  placeholder="e.g. Base"
                  list="known-chains"
                  className="mt-1 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2.5 text-sm font-normal text-zinc-100 placeholder:text-zinc-500 focus:border-emerald-400 focus:outline-none"
                />
                <datalist id="known-chains">
                  {KNOWN_CHAINS.map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="text-xs font-semibold text-zinc-300">
                  Type
                  <select
                    value={form.type}
                    onChange={(e) => setForm({ ...form, type: e.target.value as GarapanType })}
                    className="mt-1 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2.5 text-sm font-normal text-zinc-100 focus:border-emerald-400 focus:outline-none"
                  >
                    {(Object.keys(TYPE_LABELS) as GarapanType[]).map((t) => (
                      <option key={t} value={t}>
                        {TYPE_LABELS[t]}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="text-xs font-semibold text-zinc-300">
                  Points per claim
                  <input
                    type="number"
                    min={0}
                    value={form.points}
                    onChange={(e) => setForm({ ...form, points: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2.5 text-sm font-normal text-zinc-100 focus:border-emerald-400 focus:outline-none"
                  />
                </label>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label className="text-xs font-semibold text-zinc-300">
                  Claim cycle (hours, 0 = one-off)
                  <input
                    type="number"
                    min={0}
                    value={form.cycleHours}
                    onChange={(e) => setForm({ ...form, cycleHours: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2.5 text-sm font-normal text-zinc-100 focus:border-emerald-400 focus:outline-none"
                  />
                </label>
                <label className="text-xs font-semibold text-zinc-300">
                  Deadline
                  <input
                    type="date"
                    value={form.deadline}
                    onChange={(e) => setForm({ ...form, deadline: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2.5 text-sm font-normal text-zinc-100 focus:border-emerald-400 focus:outline-none"
                  />
                </label>
              </div>
              <label className="text-xs font-semibold text-zinc-300">
                Notes
                <textarea
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  placeholder="Anything worth remembering…"
                  rows={2}
                  className="mt-1 w-full resize-none rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2.5 text-sm font-normal text-zinc-100 placeholder:text-zinc-500 focus:border-emerald-400 focus:outline-none"
                />
              </label>
              {formError && <p className="text-xs font-semibold text-red-300">{formError}</p>}
              <div className="flex gap-2">
                <button
                  onClick={saveForm}
                  className="flex-1 rounded-full bg-emerald-400 px-4 py-2.5 text-sm font-bold text-zinc-950 transition hover:bg-emerald-300 active:scale-95"
                >
                  {modal.mode === "add" ? "Add garapan" : "Save changes"}
                </button>
                <button
                  onClick={() => setModal(null)}
                  className="rounded-full bg-zinc-800 px-4 py-2.5 text-sm font-bold text-zinc-200 ring-1 ring-zinc-700 transition hover:bg-zinc-700 active:scale-95"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Toast */}
      {toast && (
        <div className="fixed bottom-5 left-1/2 z-50 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 rounded-full bg-emerald-400 px-5 py-3 text-center text-sm font-bold text-zinc-950 shadow-2xl">
          {toast}
        </div>
      )}
    </div>
  );
}
