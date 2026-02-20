import type { AgentConfig } from "../agents/config.js";

export type AgentLoop = (agentId: string, config: AgentConfig) => Promise<void>;

const running = new Map<string, { stop: () => void }>();
const agentLoops = new Map<string, AgentLoop>();

export function registerLoop(agentId: string, loop: AgentLoop): void {
  agentLoops.set(agentId, loop);
}

export function startAgent(agentId: string, config: AgentConfig): void {
  const loop = agentLoops.get(agentId);
  if (!loop) throw new Error(`No loop registered for agent: ${agentId}`);

  let cancelled = false;
  const stop = () => {
    cancelled = true;
  };
  running.set(agentId, { stop });

  (async () => {
    while (!cancelled) {
      try {
        await loop(agentId, config);
      } catch (e) {
        if (!cancelled) console.error(`Agent ${agentId} error:`, e);
      }
      if (cancelled) break;
      await sleep(500);
    }
    running.delete(agentId);
  })();
}

export function stopAgent(agentId: string): void {
  const r = running.get(agentId);
  if (r) r.stop();
}

export function getAgentStatus(agentId: string): "running" | "stopped" {
  return running.has(agentId) ? "running" : "stopped";
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}
