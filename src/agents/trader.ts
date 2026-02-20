import { Transaction, SystemProgram } from "@solana/web3.js";
import { BaseAgent, type AgentContext } from "./base.js";
import { logger } from "../utils/logger.js";

const LAMPORTS_PER_SOL = 1e9;
const MIN_BALANCE = 0.3 * LAMPORTS_PER_SOL;
const TRADE_AMOUNT = 0.2 * LAMPORTS_PER_SOL;

export class TraderAgent extends BaseAgent {
  private peerId: string = "AllocatorAgent";

  setPeer(id: string): void {
    this.peerId = id;
  }

  async observe(): Promise<void> {
    await this.ctx.walletEngine.getBalance(this.agentId);
  }

  async decide(): Promise<Transaction | null> {
    const balance = await this.ctx.walletEngine.getBalance(this.agentId);
    if (balance < MIN_BALANCE + TRADE_AMOUNT) return null;
    const toPubkey = this.ctx.walletEngine.getPublicKey(this.peerId);
    const tx = new Transaction().add(
      SystemProgram.transfer({
        fromPubkey: this.ctx.walletEngine.getPublicKey(this.agentId),
        toPubkey,
        lamports: TRADE_AMOUNT,
      })
    );
    return tx;
  }
}

export async function runTraderLoop(ctx: AgentContext): Promise<void> {
  const agent = new TraderAgent(ctx);
  agent.setPeer("AllocatorAgent");
  await agent.observe();
  const tx = await agent.decide();
  if (tx) {
    logger.run("TraderAgent", "executing transfer...");
    const result = await agent.execute(tx);
    if (result.success && result.signature) {
      logger.confirmed(result.signature);
    }
  }
}
