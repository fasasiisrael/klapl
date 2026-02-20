import { Transaction, SystemProgram } from "@solana/web3.js";
import { BaseAgent, type AgentContext } from "./base.js";
import { logger } from "../utils/logger.js";

const LAMPORTS_PER_SOL = 1e9;
const MIN_BALANCE = 0.5 * LAMPORTS_PER_SOL;
const FUND_AMOUNT = 0.5 * LAMPORTS_PER_SOL;

export class TreasuryAgent extends BaseAgent {
  private recipientIds: string[] = [];

  setRecipients(ids: string[]): void {
    this.recipientIds = ids.filter((id) => id !== this.agentId);
  }

  async observe(): Promise<void> {
    const balance = await this.ctx.walletEngine.getBalance(this.agentId);
    if (balance < MIN_BALANCE) return;
    for (const id of this.recipientIds) {
      const b = await this.ctx.walletEngine.getBalance(id);
      if (b < MIN_BALANCE) return;
    }
  }

  async decide(): Promise<Transaction | null> {
    const balance = await this.ctx.walletEngine.getBalance(this.agentId);
    if (balance < MIN_BALANCE + FUND_AMOUNT) return null;
    for (const toId of this.recipientIds) {
      const toBalance = await this.ctx.walletEngine.getBalance(toId);
      if (toBalance < MIN_BALANCE) {
        const toPubkey = this.ctx.walletEngine.getPublicKey(toId);
        const tx = new Transaction().add(
          SystemProgram.transfer({
            fromPubkey: this.ctx.walletEngine.getPublicKey(this.agentId),
            toPubkey: toPubkey,
            lamports: Math.min(FUND_AMOUNT, balance - MIN_BALANCE - 5000),
          })
        );
        return tx;
      }
    }
    return null;
  }
}

export async function runTreasuryLoop(ctx: AgentContext): Promise<void> {
  const agent = new TreasuryAgent(ctx);
  agent.setRecipients(["TraderAgent", "AllocatorAgent"]);
  await agent.observe();
  const tx = await agent.decide();
  if (tx) {
    logger.run("TreasuryAgent", "executing transfer...");
    const result = await agent.execute(tx);
    if (result.success && result.signature) {
      logger.confirmed(result.signature);
    }
  }
}
