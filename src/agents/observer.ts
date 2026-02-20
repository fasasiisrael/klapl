import { BaseAgent, type AgentContext } from "./base.js";
import { logger } from "../utils/logger.js";

export class ObserverAgent extends BaseAgent {
  async observe(): Promise<void> {
    const balance = await this.ctx.walletEngine.getBalance(this.agentId);
    logger.debug(`ObserverAgent balance: ${balance} lamports`);
  }

  async decide(): Promise<import("@solana/web3.js").Transaction | null> {
    return null;
  }
}

export async function runObserverLoop(ctx: AgentContext): Promise<void> {
  const agent = new ObserverAgent(ctx);
  await agent.observe();
}
