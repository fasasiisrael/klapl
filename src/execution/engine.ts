import { Connection, Transaction } from "@solana/web3.js";
import type { WalletEngine } from "../wallet/wallet-engine.js";
import { getPolicy, validateTransaction, recordTransactionTime, recordDailySpend } from "../policy/index.js";
import { appendLog } from "./execution-log.js";
import { getConnection } from "../utils/rpc.js";

const DEFAULT_CONFIRM_MS = 60_000;
const DEFAULT_RETRIES = 3;
const RETRY_DELAY_MS = 2000;

function sumLamports(tx: Transaction): number {
  let total = 0;
  for (const ix of tx.instructions) {
    if (ix.programId.toBase58() === "11111111111111111111111111111111") {
      const data = ix.data;
      if (data[0] === 2) total += Number(data.readBigUInt64LE(4));
    }
  }
  return total;
}

export interface ExecutionEngineConfig {
  walletEngine: WalletEngine;
  connection?: Connection;
  confirmTimeoutMs?: number;
  maxRetries?: number;
}

export class ExecutionEngine {
  private readonly walletEngine: WalletEngine;
  private readonly connection: Connection;
  private readonly confirmTimeoutMs: number;
  private readonly maxRetries: number;

  constructor(config: ExecutionEngineConfig) {
    this.walletEngine = config.walletEngine;
    this.connection = config.connection ?? getConnection();
    this.confirmTimeoutMs = config.confirmTimeoutMs ?? DEFAULT_CONFIRM_MS;
    this.maxRetries = config.maxRetries ?? DEFAULT_RETRIES;
  }

  async execute(
    agentId: string,
    policyId: string,
    tx: Transaction,
    action: string
  ): Promise<{ success: boolean; signature?: string; error?: string }> {
    const policy = getPolicy(policyId);
    if (!policy) {
      appendLog({ agentId, action, status: "failed" });
      return { success: false, error: `Policy not found: ${policyId}` };
    }

    const validation = validateTransaction(agentId, tx, policy);
    if (!validation.ok) {
      appendLog({ agentId, action, status: "failed" });
      return { success: false, error: validation.reason };
    }

    let signed: Transaction;
    try {
      signed = await this.walletEngine.signTransaction(agentId, tx);
    } catch (e) {
      const err = e instanceof Error ? e.message : String(e);
      appendLog({ agentId, action, status: "failed" });
      return { success: false, error: err };
    }

    let lastError: string | undefined;
    for (let attempt = 0; attempt < this.maxRetries; attempt++) {
      try {
        const sig = await this.connection.sendRawTransaction(signed.serialize(), {
          skipPreflight: false,
          maxRetries: 2,
        });
        const { blockhash, lastValidBlockHeight } = await this.connection.getLatestBlockhash("confirmed");
        await this.connection.confirmTransaction(
          { signature: sig, blockhash, lastValidBlockHeight },
          "confirmed"
        );
        const status = await this.connection.getSignatureStatus(sig);
        if (status.value?.err) {
          lastError = String(status.value.err);
          await sleep(RETRY_DELAY_MS);
          continue;
        }
        recordTransactionTime(agentId);
        recordDailySpend(agentId, policy, sumLamports(signed));
        appendLog({
          agentId,
          action,
          txSignature: sig,
          status: "confirmed",
        });
        return { success: true, signature: sig };
      } catch (e) {
        lastError = e instanceof Error ? e.message : String(e);
        await sleep(RETRY_DELAY_MS);
      }
    }
    appendLog({ agentId, action, status: "failed" });
    return { success: false, error: lastError };
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}
