import "dotenv/config";
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { LAMPORTS_PER_SOL } from "@solana/web3.js";
import { WalletEngine } from "../wallet/wallet-engine.js";
import { ExecutionEngine } from "../execution/engine.js";
import { registerPolicy } from "../policy/index.js";
import { registerAgent, getAgentConfig } from "../execution/runtime.js";
import { logger } from "../utils/logger.js";
import { getConnection } from "../utils/rpc.js";
import { deriveEncryptionKey, randomSalt } from "../utils/crypto.js";
import { SYSTEM_PROGRAM } from "../policy/types.js";
import { runTreasuryLoop } from "../agents/treasury.js";
import { runTraderLoop } from "../agents/trader.js";
import { runAllocatorLoop } from "../agents/allocator.js";
import { runObserverLoop } from "../agents/observer.js";
import type { AgentContext } from "../agents/base.js";

const AGENT_IDS = ["TreasuryAgent", "TraderAgent", "AllocatorAgent", "ObserverAgent"];
const KEYSTORE_DIR = ".keystore";

function loadMasterSeed(): Buffer {
  const path = process.env.MASTER_SEED_PATH ?? join(process.cwd(), ".master_seed");
  if (existsSync(path)) {
    return Buffer.from(readFileSync(path, "utf8").trim(), "hex");
  }
  const fallback = Buffer.from("klapl-devnet-master-seed-32-bytes!!!!!!!!", "utf8");
  return fallback.subarray(0, 32);
}

function getEncryptionKey(): Buffer {
  const pass = process.env.KEYSTORE_PASSPHRASE ?? "klapl-default-keystore-passphrase";
  const saltPath = join(KEYSTORE_DIR, ".salt");
  let salt: Buffer;
  if (existsSync(saltPath)) {
    salt = readFileSync(saltPath);
  } else {
    mkdirSync(KEYSTORE_DIR, { recursive: true, mode: 0o700 });
    salt = randomSalt();
    writeFileSync(saltPath, salt, { mode: 0o600 });
  }
  return deriveEncryptionKey(pass, salt);
}

async function main(): Promise<void> {
  const masterSeed = loadMasterSeed();
  const encryptionKey = getEncryptionKey();
  const connection = getConnection();

  const walletEngine = new WalletEngine({
    masterSeed,
    encryptionKey,
    connection,
  });
  const executionEngine = new ExecutionEngine({
    walletEngine,
    connection,
    confirmTimeoutMs: 60_000,
    maxRetries: 3,
  });

  logger.init("Derived 4 agent wallets");

  for (const id of AGENT_IDS) {
    if (!walletEngine.hasWallet(id)) {
      walletEngine.createAgentWallet(id);
    }
  }

  registerPolicy("treasury", {
    maxSpend: 5 * LAMPORTS_PER_SOL,
    allowedInstructions: [SYSTEM_PROGRAM],
    cooldownSeconds: 30,
    dailyBudget: 5 * LAMPORTS_PER_SOL,
  });
  registerPolicy("trader", {
    maxSpend: 1 * LAMPORTS_PER_SOL,
    allowedInstructions: [SYSTEM_PROGRAM],
    cooldownSeconds: 30,
  });
  registerPolicy("allocator", {
    maxSpend: 1 * LAMPORTS_PER_SOL,
    allowedInstructions: [SYSTEM_PROGRAM],
    cooldownSeconds: 30,
  });
  registerPolicy("observer", {
    maxSpend: 0,
    allowedInstructions: [],
    cooldownSeconds: 0,
  });

  registerAgent({ id: "TreasuryAgent", role: "treasury", strategy: "fund", policyId: "treasury" });
  registerAgent({ id: "TraderAgent", role: "trader", strategy: "transfer", policyId: "trader" });
  registerAgent({ id: "AllocatorAgent", role: "allocator", strategy: "rebalance", policyId: "allocator" });
  registerAgent({ id: "ObserverAgent", role: "observer", strategy: "read", policyId: "observer" });

  const treasuryPubkey = walletEngine.getPublicKey("TreasuryAgent");
  const balanceBefore = await connection.getBalance(treasuryPubkey);
  
  if (process.env.SKIP_AIRDROP === "true") {
    logger.info(`Skipping airdrop (SKIP_AIRDROP=true). Current balance: ${(balanceBefore / LAMPORTS_PER_SOL).toFixed(2)} SOL`);
  } else if (balanceBefore < 2 * LAMPORTS_PER_SOL) {
    logger.init("Requesting airdrop for TreasuryAgent...");
    let airdropSuccess = false;
    const airdropAmounts = [1 * LAMPORTS_PER_SOL];
    const maxAirdropRetries = 3;
    
    for (const amount of airdropAmounts) {
      if (airdropSuccess) break;
      
      for (let attempt = 0; attempt < maxAirdropRetries; attempt++) {
        try {
          if (attempt > 0) {
            const delay = attempt === 1 ? 10000 : attempt === 2 ? 20000 : 30000;
            logger.info(`Waiting ${delay / 1000}s before retry (rate limit protection)...`);
            await new Promise((r) => setTimeout(r, delay));
          } else {
            await new Promise((r) => setTimeout(r, 5000));
          }
          
          const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash("confirmed");
          const sig = await connection.requestAirdrop(treasuryPubkey, amount);
          await connection.confirmTransaction({ signature: sig, blockhash, lastValidBlockHeight }, "confirmed");
          airdropSuccess = true;
          logger.init(`Airdrop confirmed: ${sig.slice(0, 8)}... (${(amount / LAMPORTS_PER_SOL).toFixed(1)} SOL)`);
          break;
        } catch (e) {
          const errMsg = e instanceof Error ? e.message : String(e);
          const isRateLimit = errMsg.includes("429") || errMsg.includes("Too Many Requests") || errMsg.includes("403");
          const isDailyLimit = errMsg.includes("1 SOL per project per day") || errMsg.includes("limit of 1 SOL");
          
          if (isDailyLimit) {
            logger.info(`Devnet faucet daily limit reached (1 SOL per project per day). Current balance: ${(balanceBefore / LAMPORTS_PER_SOL).toFixed(4)} SOL`);
            logger.info(`Options: 1) Wait 24 hours, 2) Manually fund ${treasuryPubkey.toBase58()}, 3) Set SKIP_AIRDROP=true`);
            break;
          }
          
          if (attempt < maxAirdropRetries - 1) {
            const delay = attempt === 0 ? 15000 : attempt === 1 ? 30000 : 60000;
            logger.info(`Airdrop attempt ${attempt + 1} failed (${(amount / LAMPORTS_PER_SOL).toFixed(1)} SOL): ${isRateLimit ? "Rate limited" : errMsg}. Waiting ${delay / 1000}s...`);
            await new Promise((r) => setTimeout(r, delay));
          } else {
            logger.info(`Airdrop failed for ${(amount / LAMPORTS_PER_SOL).toFixed(1)} SOL after ${maxAirdropRetries} attempts${isRateLimit ? " (rate limited)" : ""}.`);
            if (amount === airdropAmounts[airdropAmounts.length - 1] && isRateLimit) {
              await new Promise((r) => setTimeout(r, 10000));
            }
          }
        }
      }
    }
    
    if (!airdropSuccess) {
      const currentBalance = await connection.getBalance(treasuryPubkey);
      if (currentBalance < 0.1 * LAMPORTS_PER_SOL) {
        logger.error("Insufficient balance to run simulation.");
        logger.info("Devnet faucet limits: 1 SOL per project per day (regardless of RPC provider).");
        logger.info("Options:");
        logger.info(`1. Manually fund TreasuryAgent: ${treasuryPubkey.toBase58()}`);
        logger.info("2. Wait 24 hours for daily limit reset");
        logger.info("3. Set SKIP_AIRDROP=true if account is already funded");
        logger.info("Note: Helius/Alchemy RPC helps with RPC rate limits, not faucet daily limits.");
        process.exit(1);
      } else {
        logger.info(`Continuing with existing balance: ${(currentBalance / LAMPORTS_PER_SOL).toFixed(2)} SOL`);
      }
    }
  } else if (balanceBefore >= 2 * LAMPORTS_PER_SOL) {
    logger.info(`TreasuryAgent already funded: ${(balanceBefore / LAMPORTS_PER_SOL).toFixed(2)} SOL`);
  }
  
  const balanceAfter = await connection.getBalance(treasuryPubkey);
  logger.funded("TreasuryAgent", `${(balanceAfter / LAMPORTS_PER_SOL).toFixed(2)} SOL`);

  const ctx = (id: string): AgentContext => {
    const config = getAgentConfig(id);
    if (!config) throw new Error(`Agent not registered: ${id}`);
    return { walletEngine, executionEngine, config };
  };

  await runTreasuryLoop(ctx("TreasuryAgent"));
  await runTraderLoop(ctx("TraderAgent"));
  await runAllocatorLoop(ctx("AllocatorAgent"));
  await runObserverLoop(ctx("ObserverAgent"));

  logger.info("Simulation complete.");
}

main().catch((e) => {
  logger.error(String(e));
  process.exit(1);
});
