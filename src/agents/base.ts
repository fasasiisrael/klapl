import { Transaction } from "@solana/web3.js";
import type { WalletEngine } from "../wallet/wallet-engine.js";
import type { ExecutionEngine } from "../execution/engine.js";
import type { AgentConfig } from "./config.js";

export interface AgentContext {
  walletEngine: WalletEngine;
  executionEngine: ExecutionEngine;
  config: AgentConfig;
}

export abstract class BaseAgent {
  constructor(protected readonly ctx: AgentContext) {}

  get agentId(): string {
    return this.ctx.config.id;
  }

  get policyId(): string {
    return this.ctx.config.policyId;
  }

  abstract observe(): Promise<void>;
  abstract decide(): Promise<Transaction | null>;

  async execute(tx: Transaction): Promise<{ success: boolean; signature?: string; error?: string }> {
    return this.ctx.executionEngine.execute(
      this.agentId,
      this.policyId,
      tx,
      this.ctx.config.strategy
    );
  }
}
