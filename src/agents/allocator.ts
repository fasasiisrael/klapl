import { Transaction, SystemProgram } from "@solana/web3.js";
import { BaseAgent, type AgentContext } from "./base.js";
import { logger } from "../utils/logger.js";

const LAMPORTS_PER_SOL = 1e9;
const REBALANCE_AMOUNT = 0.1 * LAMPORTS_PER_SOL;

export class AllocatorAgent extends BaseAgent {
  async observe(): Promise<void> {
    await this.ctx.walletEngine.getBalance(this.agentId);
  }

  async decide(): Promise<Transaction | null> {
    const balance = await this.ctx.walletEngine.getBalance(this.agentId);
    if (balance < REBALANCE_AMOUNT + 5000) return null;
    const toPubkey = this.ctx.walletEngine.getPublicKey("TraderAgent");
    const tx = new Transaction().add(
      SystemProgram.transfer({
        fromPubkey: this.ctx.walletEngine.getPublicKey(this.agentId),
        toPubkey,
        lamports: REBALANCE_AMOUNT,
      })
    );
    return tx;
  }
}

export async function runAllocatorLoop(ctx: AgentContext): Promise<void> {
  const agent = new AllocatorAgent(ctx);
  await agent.observe();
  const tx = await agent.decide();
  if (tx) {
    logger.run("AllocatorAgent", "executing rebalance...");
    const result = await agent.execute(tx);
    if (result.success) {
      logger.policy("AllocatorAgent within spend limits");
      if (result.signature) logger.confirmed(result.signature);
    }
  } else {
    logger.policy("AllocatorAgent within spend limits");
  }
}
