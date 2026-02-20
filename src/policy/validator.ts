import { Transaction } from "@solana/web3.js";
import type { Policy } from "./types.js";

export type ValidationResult = { ok: true } | { ok: false; reason: string };

const lastTxTimeByAgent = new Map<string, number>();
const dailySpendByAgent = new Map<string, { amount: number; resetAt: number }>();

function getDailySpend(agentId: string, policy: Policy): number {
  const now = Date.now();
  const entry = dailySpendByAgent.get(agentId);
  if (!entry) return 0;
  if (now >= entry.resetAt) return 0;
  return entry.amount;
}

function addDailySpend(agentId: string, policy: Policy, lamports: number): void {
  const now = Date.now();
  const resetAt = now + 24 * 60 * 60 * 1000;
  const entry = dailySpendByAgent.get(agentId);
  const amount = (entry && now < entry.resetAt ? entry.amount : 0) + lamports;
  dailySpendByAgent.set(agentId, { amount, resetAt });
}

function sumTransferLamports(tx: Transaction): number {
  let total = 0;
  for (const ix of tx.instructions) {
    if (ix.programId.toBase58() === "11111111111111111111111111111111") {
      const data = ix.data;
      if (data[0] === 2) {
        const lamports = data.readBigUInt64LE(4);
        total += Number(lamports);
      }
    }
  }
  return total;
}

function getProgramIds(tx: Transaction): Set<string> {
  const ids = new Set<string>();
  for (const ix of tx.instructions) {
    ids.add(ix.programId.toBase58());
  }
  return ids;
}

export function validateTransaction(
  agentId: string,
  tx: Transaction,
  policy: Policy
): ValidationResult {
  const spend = sumTransferLamports(tx);
  if (spend > policy.maxSpend) {
    return { ok: false, reason: `Spend ${spend} exceeds maxSpend ${policy.maxSpend}` };
  }

  const programIds = getProgramIds(tx);
  for (const pid of programIds) {
    if (!policy.allowedInstructions.includes(pid)) {
      return { ok: false, reason: `Program ${pid} not in allowedInstructions` };
    }
  }

  const last = lastTxTimeByAgent.get(agentId);
  if (last !== undefined && policy.cooldownSeconds > 0) {
    const elapsed = (Date.now() - last) / 1000;
    if (elapsed < policy.cooldownSeconds) {
      return {
        ok: false,
        reason: `Cooldown: ${policy.cooldownSeconds - elapsed}s remaining`,
      };
    }
  }

  if (policy.dailyBudget !== undefined) {
    const current = getDailySpend(agentId, policy);
    if (current + spend > policy.dailyBudget) {
      return {
        ok: false,
        reason: `Daily budget would be exceeded (${current + spend} > ${policy.dailyBudget})`,
      };
    }
  }

  return { ok: true };
}

export function recordTransactionTime(agentId: string): void {
  lastTxTimeByAgent.set(agentId, Date.now());
}

export function recordDailySpend(
  agentId: string,
  policy: Policy,
  lamports: number
): void {
  addDailySpend(agentId, policy, lamports);
}

export function resetPolicyStateForTests(): void {
  lastTxTimeByAgent.clear();
  dailySpendByAgent.clear();
}
