import { describe, it, expect } from "vitest";
import { Keypair, Transaction, SystemProgram } from "@solana/web3.js";
import { deriveKeypair } from "../derivation.js";

describe("derivation", () => {
  const masterSeed = Buffer.from("test-master-seed-32-bytes!!!!!!!!!!", "utf8");

  it("same masterSeed and agentId yield same keypair", () => {
    const a = deriveKeypair(masterSeed, "agent1");
    const b = deriveKeypair(masterSeed, "agent1");
    expect(a.publicKey.toBase58()).toBe(b.publicKey.toBase58());
    expect(Buffer.from(a.secretKey).equals(Buffer.from(b.secretKey))).toBe(true);
  });

  it("different agentId yield different keypair", () => {
    const a = deriveKeypair(masterSeed, "agent1");
    const b = deriveKeypair(masterSeed, "agent2");
    expect(a.publicKey.toBase58()).not.toBe(b.publicKey.toBase58());
  });

  it("different masterSeed yield different keypair", () => {
    const otherSeed = Buffer.from("other-master-seed-32-bytes!!!!!!!!!!!", "utf8");
    const a = deriveKeypair(masterSeed, "agent1");
    const b = deriveKeypair(otherSeed, "agent1");
    expect(a.publicKey.toBase58()).not.toBe(b.publicKey.toBase58());
  });

  it("derived keypair can sign a transaction", () => {
    const kp = deriveKeypair(masterSeed, "signer");
    const tx = new Transaction().add(
      SystemProgram.transfer({
        fromPubkey: kp.publicKey,
        toPubkey: Keypair.generate().publicKey,
        lamports: 1,
      })
    );
    tx.feePayer = kp.publicKey;
    tx.recentBlockhash = "11111111111111111111111111111111";
    tx.sign(kp);
    expect(tx.signatures.length).toBe(1);
  });

  it("wallet derivation completes in under 50ms", () => {
    const start = performance.now();
    for (let i = 0; i < 100; i++) {
      deriveKeypair(masterSeed, `agent_${i}`);
    }
    const elapsed = performance.now() - start;
    expect(elapsed / 100).toBeLessThan(50);
  });
});
