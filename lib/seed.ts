import type { Garapan } from "./types";

/**
 * Starter data so the app feels alive on first open.
 * Generic example projects only — no wallet addresses, no private data.
 * Claim times are relative to first launch so countdowns tick live.
 */
export function seedGarapans(): Garapan[] {
  const now = Date.now();
  const h = 3_600_000;
  const iso = (ms: number) => new Date(ms).toISOString();

  return [
    {
      id: "seed-asentum",
      name: "Asentum",
      chain: "Asentum Testnet",
      type: "faucet",
      deadline: "2027-02-01",
      points: 5,
      cycleHours: 6,
      lastClaimAt: iso(now - 5 * h - 12 * 60_000),
      claims: 12,
      status: "active",
      notes: "Faucet every 6h. Daily check-in gives bonus points.",
      createdAt: iso(now - 20 * 24 * h),
    },
    {
      id: "seed-flop",
      name: "FLOP Network",
      chain: "FLOP Testnet",
      type: "faucet",
      deadline: "2027-01-31",
      points: 1,
      cycleHours: 24,
      lastClaimAt: iso(now - 20 * h),
      claims: 4,
      status: "active",
      notes: "Daily faucet grant. Watch the queue — it fills up fast.",
      createdAt: iso(now - 12 * 24 * h),
    },
    {
      id: "seed-kenomic",
      name: "Kenomic",
      chain: "Arbitrum Sepolia",
      type: "testnet",
      deadline: "2027-01-15",
      points: 210,
      cycleHours: 0,
      lastClaimAt: iso(now - 3 * 24 * h),
      claims: 3,
      status: "active",
      notes: "Chat with the agent, earn points, launch a token.",
      createdAt: iso(now - 6 * 24 * h),
    },
    {
      id: "seed-checkin",
      name: "Daily Check-in Quest",
      chain: "Base",
      type: "quest",
      deadline: "",
      points: 25,
      cycleHours: 24,
      lastClaimAt: iso(now - 2 * h),
      claims: 7,
      status: "active",
      notes: "Simple daily quest — never miss a day, keep the streak.",
      createdAt: iso(now - 7 * 24 * h),
    },
    {
      id: "seed-longyu",
      name: "Longyu Genesis Mint",
      chain: "LONGYU",
      type: "airdrop",
      deadline: "2026-12-11",
      points: 100,
      cycleHours: 0,
      lastClaimAt: null,
      claims: 0,
      status: "active",
      notes: "Free mint, 1 per wallet. Deadline is coming up fast.",
      createdAt: iso(now - 2 * 24 * h),
    },
    {
      id: "seed-motes",
      name: "Motes Allowlist",
      chain: "Robinhood Chain",
      type: "airdrop",
      deadline: "2026-12-01",
      points: 50,
      cycleHours: 0,
      lastClaimAt: iso(now - 6 * 24 * h),
      claims: 1,
      status: "done",
      notes: "Allowlist application submitted. Waiting for eligibility.",
      createdAt: iso(now - 16 * 24 * h),
    },
  ];
}
