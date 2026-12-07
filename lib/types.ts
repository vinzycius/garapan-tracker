export type GarapanType = "faucet" | "quest" | "testnet" | "airdrop";

export type GarapanStatus = "active" | "done";

export interface Garapan {
  id: string;
  name: string;
  chain: string;
  type: GarapanType;
  /** ISO date string (YYYY-MM-DD) or "" when there is no deadline */
  deadline: string;
  /** Points earned per claim / per completion */
  points: number;
  /** Claim cycle in hours. 0 = one-off task, no repeating claim. */
  cycleHours: number;
  /** ISO timestamp of the last claim, or null if never claimed */
  lastClaimAt: string | null;
  /** How many times this task has been claimed/completed */
  claims: number;
  status: GarapanStatus;
  notes: string;
  createdAt: string;
}

export interface StreakState {
  /** YYYY-MM-DD of the last day a claim happened */
  lastClaimDate: string | null;
  streak: number;
}

export const TYPE_LABELS: Record<GarapanType, string> = {
  faucet: "Faucet",
  quest: "Quest",
  testnet: "Testnet",
  airdrop: "Airdrop",
};

export const TYPE_COLORS: Record<GarapanType, string> = {
  faucet: "bg-sky-500/15 text-sky-300 ring-sky-500/30",
  quest: "bg-violet-500/15 text-violet-300 ring-violet-500/30",
  testnet: "bg-amber-500/15 text-amber-300 ring-amber-500/30",
  airdrop: "bg-emerald-500/15 text-emerald-300 ring-emerald-500/30",
};

export function uid(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
}

/** Next claim time for a cyclic task. Returns null for one-off tasks. */
export function nextClaimAt(g: Garapan): Date | null {
  if (g.cycleHours <= 0) return null;
  if (!g.lastClaimAt) return new Date(); // never claimed -> claimable now
  return new Date(new Date(g.lastClaimAt).getTime() + g.cycleHours * 3_600_000);
}

export function isClaimReady(g: Garapan, now: Date): boolean {
  const next = nextClaimAt(g);
  if (!next) return false;
  return next.getTime() <= now.getTime();
}

export function isOverdue(g: Garapan, now: Date): boolean {
  if (g.status !== "active" || !g.deadline) return false;
  const end = new Date(`${g.deadline}T23:59:59`);
  return end.getTime() < now.getTime();
}

/** Points already earned from this task. */
export function earnedPoints(g: Garapan): number {
  if (g.cycleHours > 0) return g.claims * g.points;
  return g.status === "done" ? g.points : 0;
}

export function todayKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function yesterdayKey(d: Date): string {
  return todayKey(new Date(d.getTime() - 86_400_000));
}

/** Human countdown: "2d 04:12:33" or "04:12:33" or "Ready". */
export function formatCountdown(target: Date, now: Date): string {
  const diff = target.getTime() - now.getTime();
  if (diff <= 0) return "Ready";
  const totalSec = Math.floor(diff / 1000);
  const d = Math.floor(totalSec / 86400);
  const h = Math.floor((totalSec % 86400) / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  const clock = `${pad(h)}:${pad(m)}:${pad(s)}`;
  return d > 0 ? `${d}d ${clock}` : clock;
}

/** Short "in 3d 4h" style label for a deadline. */
export function formatDeadlineLabel(deadline: string, now: Date): string {
  if (!deadline) return "No deadline";
  const end = new Date(`${deadline}T23:59:59`);
  const diff = end.getTime() - now.getTime();
  if (diff <= 0) return "Overdue";
  const days = Math.floor(diff / 86_400_000);
  if (days >= 1) return `in ${days}d`;
  const hours = Math.floor(diff / 3_600_000);
  if (hours >= 1) return `in ${hours}h`;
  const mins = Math.floor(diff / 60_000);
  return `in ${mins}m`;
}

export function formatDateTime(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  return d.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}
