import type { AgentConfig } from "../agents/config.js";
import { registerLoop, startAgent, stopAgent, getAgentStatus } from "./scheduler.js";

const agents = new Map<string, AgentConfig>();

export function registerAgent(config: AgentConfig): void {
  agents.set(config.id, config);
}

export function getAgentConfig(agentId: string): AgentConfig | undefined {
  return agents.get(agentId);
}

export function startAgentRuntime(agentId: string, loop: (agentId: string, config: AgentConfig) => Promise<void>): void {
  const config = agents.get(agentId);
  if (!config) throw new Error(`Agent not registered: ${agentId}`);
  registerLoop(agentId, loop);
  startAgent(agentId, config);
}

export function stopAgentRuntime(agentId: string): void {
  stopAgent(agentId);
}

export function getAgentStatusRuntime(agentId: string): "running" | "stopped" {
  return getAgentStatus(agentId);
}
