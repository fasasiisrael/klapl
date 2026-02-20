import { describe, it, expect, beforeEach } from "vitest";
import { Transaction, SystemProgram, Keypair, PublicKey } from "@solana/web3.js";
import {
  validateTransaction,
  resetPolicyStateForTests,
  recordTransactionTime,
  recordDailySpend,
} from "../validator.js";
import type { Policy } from "../types.js";
import { SYSTEM_PROGRAM, TOKEN_PROGRAM } from "../types.js";

const defaultPolicy: Policy = {
  maxSpend: 1e9,
  allowedInstructions: [SYSTEM_PROGRAM],
  cooldownSeconds: 1,
  dailyBudget: 5e9,
};

function transferTx(lamports: number, from: Keypair, to: Keypair): Transaction {
  const tx = new Transaction().add(
    SystemProgram.transfer({
      fromPubkey: from.publicKey,
      toPubkey: to.publicKey,
      lamports,
    })
  );
  return tx;
}

describe("policy validator", () => {
  beforeEach(() => resetPolicyStateForTests());

  it("valid tx passes", () => {
    const from = Keypair.generate();
    const to = Keypair.generate();
    const tx = transferTx(5e8, from, to);
    const r = validateTransaction("a1", tx, defaultPolicy);
    expect(r.ok).toBe(true);
  });

  it("over-spend fails", () => {
    const from = Keypair.generate();
    const to = Keypair.generate();
    const tx = transferTx(2e9, from, to);
    const r = validateTransaction("a1", tx, defaultPolicy);
    expect(r.ok).toBe(false);
    expect((r as { reason: string }).reason).toContain("maxSpend");
  });

  it("cooldown violation fails", () => {
    const from = Keypair.generate();
    const to = Keypair.generate();
    const tx = transferTx(5e8, from, to);
    recordTransactionTime("a1");
    const r = validateTransaction("a1", tx, defaultPolicy);
    expect(r.ok).toBe(false);
    expect((r as { reason: string }).reason).toContain("Cooldown");
  });

  it("daily budget violation fails", () => {
    const from = Keypair.generate();
    const to = Keypair.generate();
    recordDailySpend("a1", defaultPolicy, 4e9);
    const tx = transferTx(1e9, from, to);
    const r = validateTransaction("a1", tx, { ...defaultPolicy, dailyBudget: 4e9 });
    expect(r.ok).toBe(false);
    expect((r as { reason: string }).reason).toContain("Daily budget");
  });

  it("disallowed program fails", () => {
    const tx = new Transaction().add({
      keys: [],
      programId: new PublicKey(TOKEN_PROGRAM),
      data: Buffer.alloc(0),
    });
    const r = validateTransaction("a1", tx, defaultPolicy);
    expect(r.ok).toBe(false);
    expect((r as { reason: string }).reason).toContain("not in allowedInstructions");
  });
});
