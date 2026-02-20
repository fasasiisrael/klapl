import "dotenv/config";
import { describe, it, expect, beforeAll } from "vitest";
import { Connection, Keypair, LAMPORTS_PER_SOL, SystemProgram, Transaction } from "@solana/web3.js";
import { WalletEngine } from "../src/wallet/wallet-engine.js";
import { ExecutionEngine } from "../src/execution/engine.js";
import { registerPolicy } from "../src/policy/index.js";
import { SYSTEM_PROGRAM } from "../src/policy/types.js";
import { getConnection } from "../src/utils/rpc.js";
import { randomBytes } from "node:crypto";
import { deriveEncryptionKey, randomSalt } from "../src/utils/crypto.js";
import { mkdirSync, writeFileSync, existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const KEYSTORE_DIR = ".keystore";

function getEncryptionKey(): Buffer {
  const pass = process.env.KEYSTORE_PASSPHRASE ?? "klapl-test-pass";
  const saltPath = join(KEYSTORE_DIR, ".salt.integration");
  let salt: Buffer;
  if (existsSync(saltPath)) {
    salt = readFileSync(saltPath);
  } else {
    mkdirSync(KEYSTORE_DIR, { recursive: true });
    salt = randomSalt();
    writeFileSync(saltPath, salt);
  }
  return deriveEncryptionKey(pass, salt);
}

describe("Devnet integration", () => {
  const connection = getConnection();
  const masterSeed = Buffer.from("klapl-integration-test-seed-32-bytes!!!!", "utf8").subarray(0, 32);
  const encryptionKey = getEncryptionKey();
  const walletEngine = new WalletEngine({ masterSeed, encryptionKey, connection });
  const executionEngine = new ExecutionEngine({ walletEngine, connection });

  beforeAll(() => {
    registerPolicy("test", {
      maxSpend: 1 * LAMPORTS_PER_SOL,
      allowedInstructions: [SYSTEM_PROGRAM],
      cooldownSeconds: 0,
    });
  });

  it("airdrop and transfer confirm on Devnet", async () => {
    const agentId = "DevnetTestAgent";
    walletEngine.createAgentWallet(agentId);
    const pubkey = walletEngine.getPublicKey(agentId);

    let balance = await connection.getBalance(pubkey);
    const requiredBalance = 1 * LAMPORTS_PER_SOL;
    
    console.log(`[Test] Wallet: ${pubkey.toBase58()}`);
    console.log(`[Test] Current balance: ${(balance / LAMPORTS_PER_SOL).toFixed(4)} SOL`);
    console.log(`[Test] Required balance: ${(requiredBalance / LAMPORTS_PER_SOL).toFixed(4)} SOL`);
    console.log(`[Test] RPC URL: ${connection.rpcEndpoint}`);

    if (process.env.SKIP_AIRDROP === "true") {
      if (balance < requiredBalance) {
        throw new Error(`Insufficient balance (${balance / LAMPORTS_PER_SOL} SOL). Set SKIP_AIRDROP=false or request airdrop manually.`);
      }
    } else if (balance < requiredBalance) {
      let airdropSuccess = false;
      const airdropAmounts = [2 * LAMPORTS_PER_SOL, 1 * LAMPORTS_PER_SOL];
      const maxAirdropRetries = 3;

      for (const amount of airdropAmounts) {
        if (airdropSuccess) break;

        for (let attempt = 0; attempt < maxAirdropRetries; attempt++) {
          try {
            if (attempt > 0) {
              const delay = attempt === 1 ? 10000 : attempt === 2 ? 20000 : 30000;
              await new Promise((r) => setTimeout(r, delay));
            } else {
              await new Promise((r) => setTimeout(r, 5000));
            }

            const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash("confirmed");
            console.log(`[Test] Requesting airdrop: ${(amount / LAMPORTS_PER_SOL).toFixed(2)} SOL (attempt ${attempt + 1}/${maxAirdropRetries})`);
            const sig = await connection.requestAirdrop(pubkey, amount);
            await connection.confirmTransaction({ signature: sig, blockhash, lastValidBlockHeight }, "confirmed");
            console.log(`[Test] Airdrop successful: ${sig.slice(0, 8)}...`);
            airdropSuccess = true;
            break;
          } catch (e) {
            const errMsg = e instanceof Error ? e.message : String(e);
            const isRateLimit = errMsg.includes("429") || errMsg.includes("Too Many Requests") || errMsg.includes("403");
            const isDailyLimit = errMsg.includes("1 SOL per project per day") || errMsg.includes("limit of 1 SOL");

            console.log(`[Test] Airdrop attempt ${attempt + 1} failed: ${isRateLimit ? "Rate limited" : errMsg}`);
            
            if (isDailyLimit) {
              console.log(`[Test] Daily limit reached: Devnet faucet allows 1 SOL per project per day.`);
              console.log(`[Test] Note: RPC provider (Helius/Alchemy) doesn't bypass faucet daily limits.`);
              console.log(`[Test] Options: 1) Wait 24 hours, 2) Manually fund ${pubkey.toBase58()}, 3) Set SKIP_AIRDROP=true`);
              const currentBalance = await connection.getBalance(pubkey);
              if (currentBalance < requiredBalance) {
                throw new Error(
                  `Daily airdrop limit reached (1 SOL per project per day). ` +
                  `Current balance: ${(currentBalance / LAMPORTS_PER_SOL).toFixed(4)} SOL. ` +
                  `Set SKIP_AIRDROP=true and manually fund ${pubkey.toBase58()}, or wait 24 hours.`
                );
              }
              break;
            }
            
            if (isRateLimit && !isDailyLimit) {
              console.log(`[Test] Rate limit info: Devnet faucet limits are per IP address, not per wallet.`);
              console.log(`[Test] This can happen if: 1) Daily limit reached, 2) Shared network/VPN, 3) Faucet temporarily dry`);
            }

            if (attempt < maxAirdropRetries - 1) {
              const delay = attempt === 0 ? 15000 : attempt === 1 ? 30000 : 60000;
              console.log(`[Test] Retrying in ${delay / 1000}s...`);
              await new Promise((r) => setTimeout(r, delay));
            } else if (amount === airdropAmounts[airdropAmounts.length - 1] && isRateLimit) {
              const currentBalance = await connection.getBalance(pubkey);
              throw new Error(
                `Airdrop failed after ${maxAirdropRetries} attempts (rate limited). ` +
                `Current balance: ${(currentBalance / LAMPORTS_PER_SOL).toFixed(4)} SOL. ` +
                `Options: 1) Set SKIP_AIRDROP=true if balance is sufficient, 2) Wait 24 hours for daily limit reset, ` +
                `3) Manually fund ${pubkey.toBase58()}`
              );
            }
          }
        }
      }

      if (!airdropSuccess) {
        throw new Error("Airdrop failed. Please try again later or set SKIP_AIRDROP=true if you have sufficient balance.");
      }
    }

    balance = await connection.getBalance(pubkey);
    expect(balance).toBeGreaterThanOrEqual(requiredBalance);

    const toKeypair = Keypair.generate();
    const tx = new Transaction().add(
      SystemProgram.transfer({
        fromPubkey: pubkey,
        toPubkey: toKeypair.publicKey,
        lamports: 1e6,
      })
    );
    const result = await executionEngine.execute(agentId, "test", tx, "integration-transfer");
    expect(result.success).toBe(true);
    expect(result.signature).toBeDefined();
    if (result.signature) {
      const status = await connection.getSignatureStatus(result.signature);
      expect(status.value?.confirmationStatus).toBeDefined();
    }
  }, 180_000);
});
