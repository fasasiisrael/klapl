export interface ExecutionLogEntry {
  agentId: string;
  action: string;
  txSignature?: string;
  timestamp: number;
  status: "pending" | "confirmed" | "failed";
}

const inMemoryLog: ExecutionLogEntry[] = [];

export function appendLog(entry: Omit<ExecutionLogEntry, "timestamp">): void {
  inMemoryLog.push({
    ...entry,
    timestamp: Date.now(),
  });
}

export function getLog(): ExecutionLogEntry[] {
  return [...inMemoryLog];
}

export function clearLog(): void {
  inMemoryLog.length = 0;
}
