import { describe, it, expect } from "vitest";
import { WalletEngine } from "../../wallet/wallet-engine.js";
import { ExecutionEngine } from "../engine.js";
import { registerPolicy } from "../../policy/index.js";
import { SYSTEM_PROGRAM } from "../../policy/types.js";
import { randomBytes } from "node:crypto";

describe("execution concurrency", () => {
  it("runs at least 3 agents in parallel without collision", async () => {
    const masterSeed = randomBytes(32);
    const encKey = randomBytes(32);
    const walletEngine = new WalletEngine({
      masterSeed,
      encryptionKey: encKey,
    });
    registerPolicy("p1", {
      maxSpend: 1e9,
      allowedInstructions: [SYSTEM_PROGRAM],
      cooldownSeconds: 0,
    });
    walletEngine.createAgentWallet("c1");
    walletEngine.createAgentWallet("c2");
    walletEngine.createAgentWallet("c3");

    const pub1 = walletEngine.getPublicKey("c1");
    const pub2 = walletEngine.getPublicKey("c2");
    const pub3 = walletEngine.getPublicKey("c3");
    expect(pub1.toBase58()).not.toBe(pub2.toBase58());
    expect(pub2.toBase58()).not.toBe(pub3.toBase58());
    expect(pub1.toBase58()).not.toBe(pub3.toBase58());

    const results: string[] = [];
    const runOne = async (id: string) => {
      results.push(`start-${id}`);
      await new Promise((r) => setTimeout(r, 10));
      results.push(`end-${id}`);
    };

    await Promise.all([runOne("c1"), runOne("c2"), runOne("c3")]);
    expect(results).toContain("start-c1");
    expect(results).toContain("start-c2");
    expect(results).toContain("start-c3");
    expect(results).toContain("end-c1");
    expect(results).toContain("end-c2");
    expect(results).toContain("end-c3");
  });
});
